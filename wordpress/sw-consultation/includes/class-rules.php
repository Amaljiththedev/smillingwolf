<?php
/**
 * The business rules, kept in step with the app's lib/admin/model.ts and
 * lib/password.ts. The app checks them first; WordPress enforces them, so
 * they hold even when someone calls WordPress directly.
 */

defined( 'ABSPATH' ) || exit;

class SWC_Rules {

	const PLANS    = array( 'trial', 'single', 'monthly', 'programme' );
	const STATUSES = array( 'trial', 'active', 'past_due', 'paused', 'closed' );
	const KINDS    = array( 'council', 'developer', 'housing', 'consultancy', 'other' );

	/** Decision 1: a free trial lasts 30 days, one site, drafts only. */
	const TRIAL_DAYS = 30;
	/** Decision 5: sites stay live this long after payment stops. */
	const GRACE_DAYS = 30;

	const MIN_PASSWORD = 12;
	const MAX_PASSWORD = 200;

	/** Why this cannot be the new password, or null. */
	public static function password_problem( $password, $email = '' ) {
		$length = mb_strlen( (string) $password );
		if ( $length < self::MIN_PASSWORD ) {
			return 'Use at least ' . self::MIN_PASSWORD . ' characters.';
		}
		if ( $length > self::MAX_PASSWORD ) {
			return 'Use ' . self::MAX_PASSWORD . ' characters or fewer.';
		}
		if ( $email && strtolower( trim( $password ) ) === strtolower( trim( $email ) ) ) {
			return 'Do not use your email address as your password.';
		}
		return null;
	}

	/**
	 * Where a client stands: trial, live, grace (with days left), suspended or closed.
	 * Same rule as standing() in the app.
	 *
	 * @param array $client Row from the clients table.
	 */
	public static function standing( $client, $today = null ) {
		$today = $today ? $today : SWC_Util::today();
		if ( 'closed' === $client['status'] ) {
			return array( 'state' => 'closed' );
		}
		if ( 'trial' === $client['status'] ) {
			return array( 'state' => 'trial', 'endsAt' => $client['trial_ends_at'] );
		}
		$unpaid  = in_array( $client['status'], array( 'past_due', 'paused' ), true );
		$expired = ( 'single' === $client['plan'] && ! empty( $client['paid_until'] ) ) ? SWC_Util::add_days( $client['paid_until'], 1 ) : null;
		$since   = null;
		if ( $unpaid ) {
			$since = ! empty( $client['grace_from'] ) ? $client['grace_from'] : $today;
		}
		if ( $expired && $expired <= $today ) {
			$since = ( $since && $since < $expired ) ? $since : $expired;
		}
		if ( ! $since ) {
			return array( 'state' => 'live' );
		}
		$ends = SWC_Util::add_days( $since, self::GRACE_DAYS );
		if ( $today <= $ends ) {
			return array( 'state' => 'grace', 'since' => $since, 'endsAt' => $ends );
		}
		return array( 'state' => 'suspended', 'since' => $since, 'endedAt' => $ends );
	}

	/** Whether visitors may see and use a consultation that belongs to this client (null = no client). */
	public static function is_open_to_visitors( $client ) {
		if ( ! $client ) {
			return true;
		}
		$state = self::standing( $client )['state'];
		return ! in_array( $state, array( 'suspended', 'closed' ), true );
	}

	/** Why a consultation of this client cannot be published, or null. */
	public static function publish_problem( $client ) {
		if ( ! $client ) {
			return null;
		}
		if ( 'trial' === $client['status'] ) {
			return SWC_Util::error( 'trial_no_publish', 'Trials can build and preview, but not publish. Choose a plan to go live.', 403 );
		}
		$state = self::standing( $client )['state'];
		if ( 'suspended' === $state || 'closed' === $state ) {
			return SWC_Util::error( 'account_suspended', 'This account is not active, so its pages cannot be published.', 403 );
		}
		return null;
	}

	/** Why another site cannot be added for this client, or null. */
	public static function site_limit_problem( $client, $count ) {
		if ( 'closed' === $client['status'] ) {
			return SWC_Util::error( 'client_closed', 'This client is closed. Reopen them before adding a site.', 409 );
		}
		if ( $count >= (int) $client['site_quota'] ) {
			$quota = (int) $client['site_quota'];
			return SWC_Util::error( 'site_limit', sprintf( 'This client has reached its limit of %d %s.', $quota, 1 === $quota ? 'site' : 'sites' ), 409 );
		}
		return null;
	}
}
