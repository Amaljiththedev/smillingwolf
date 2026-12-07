<?php
/**
 * Shared helpers: errors written for people, permissions, time, input
 * checks, rate limits and the audit log.
 */

defined( 'ABSPATH' ) || exit;

class SWC_Util {

	/** Paths the app or WordPress already use. Kept in step with RESERVED_SLUGS in the app's lib/site-address.ts. */
	const RESERVED = array(
		'api', 'app', 'builder', 'login', 'logout', 'signup', 'account', 'dashboard', 'settings',
		'plan-image', 'fonts', 'static', 'public', 'assets', 'images', 'favicon-ico', 'robots-txt', 'sitemap',
		'wp-admin', 'wp-json', 'wp-content', 'wp-includes', 'wp-login', 'feed', 'embed',
		'www', 'web', 'root', 'admin', 'main', 'invite', 'administrator', 'files', 'blog',
		'forgot-password', 'reset-password', 'people', 'payment', 'domain',
	);

	/** An error the app shows to people as it is. Codes start with swc_. */
	public static function error( $code, $message, $status = 400 ) {
		return new WP_Error( 'swc_' . $code, $message, array( 'status' => $status ) );
	}

	/** Private routes: only network admins (the app's service account, or the team). */
	public static function network_admin() {
		if ( ! is_user_logged_in() ) {
			return self::error( 'not_signed_in', 'Sign in with the app account.', 401 );
		}
		if ( ! is_super_admin( get_current_user_id() ) ) {
			return self::error( 'forbidden', 'Only a network admin can do this.', 403 );
		}
		return true;
	}

	public static function table( $name ) {
		global $wpdb;
		return $wpdb->base_prefix . 'swc_' . $name;
	}

	/** Now, in UTC, as MySQL wants it. */
	public static function now() {
		return gmdate( 'Y-m-d H:i:s' );
	}

	public static function today() {
		return gmdate( 'Y-m-d' );
	}

	/** "2026-12-02 10:00:00" (UTC) to ISO 8601, or null. */
	public static function iso( $mysql ) {
		if ( ! $mysql || '0000-00-00 00:00:00' === $mysql ) {
			return null;
		}
		return gmdate( 'Y-m-d\TH:i:s\Z', strtotime( $mysql . ' UTC' ) );
	}

	public static function add_days( $day, $days ) {
		return gmdate( 'Y-m-d', strtotime( $day . ' 00:00:00 UTC' ) + (int) $days * DAY_IN_SECONDS );
	}

	public static function is_day( $value ) {
		if ( ! is_string( $value ) || ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m ) ) {
			return false;
		}
		return (int) $m[1] >= 2000 && (int) $m[1] <= 2100 && checkdate( (int) $m[2], (int) $m[3], (int) $m[1] );
	}

	/** Why a consultation address cannot be used, or null. Same rules as the app's slugProblem(). */
	public static function slug_problem( $slug ) {
		if ( ! is_string( $slug ) || ! preg_match( '/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug ) ) {
			return 'Use lower-case letters, numbers and single hyphens.';
		}
		if ( strlen( $slug ) < 3 || strlen( $slug ) > 40 ) {
			return 'Use between 3 and 40 characters.';
		}
		if ( in_array( $slug, self::RESERVED, true ) ) {
			return 'That address is reserved. Try another.';
		}
		return null;
	}

	public static function is_email( $value ) {
		return is_string( $value ) && strlen( $value ) <= 254 && (bool) is_email( $value )
			&& preg_match( '/^[A-Za-z0-9.!#$%&\'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,63}$/', $value );
	}

	/** Plain one-line text: trimmed, single-spaced, tags and control characters removed, capped. */
	public static function line( $value, $max ) {
		$text = is_scalar( $value ) ? (string) $value : '';
		$text = wp_strip_all_tags( $text );
		$text = preg_replace( '/[\x00-\x1F\x7F]+/u', ' ', $text );
		$text = trim( preg_replace( '/\s+/u', ' ', $text ) );
		return mb_substr( $text, 0, $max );
	}

	/** Several lines of plain text, capped. */
	public static function text( $value, $max ) {
		$text = is_scalar( $value ) ? (string) $value : '';
		$text = wp_strip_all_tags( str_replace( "\r\n", "\n", $text ) );
		$text = preg_replace( '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $text );
		$text = preg_replace( "/\n{3,}/", "\n\n", $text );
		return mb_substr( trim( $text ), 0, $max );
	}

	/**
	 * A simple fixed-window rate limit kept in the network's transients.
	 * Returns false when `$key` has been used `$limit` times in `$window` seconds.
	 */
	public static function hit( $key, $limit, $window ) {
		$name  = 'swc_rl_' . md5( $key );
		$count = (int) get_site_transient( $name );
		if ( $count >= $limit ) {
			return false;
		}
		set_site_transient( $name, $count + 1, $window );
		return true;
	}

	/** One-way, salted hash of a visitor's address: enough to rate-limit, never stored in the clear. */
	public static function visitor( $request ) {
		$ip = $request->get_header( 'x-forwarded-for' );
		$ip = $ip ? trim( explode( ',', $ip )[0] ) : ( isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '' );
		return hash_hmac( 'sha256', $ip, wp_salt( 'nonce' ) );
	}

	/**
	 * The person behind this request. The app makes every call with its own
	 * account, so it names the signed-in person in an X-SWC-Actor header. The
	 * header is only believed from a network admin (the app), and only for a
	 * user who exists; otherwise the caller is the actor.
	 */
	public static function actor() {
		$me   = get_current_user_id();
		$sent = isset( $_SERVER['HTTP_X_SWC_ACTOR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_X_SWC_ACTOR'] ) ) : '';
		if ( $me && '' !== $sent && ctype_digit( $sent ) && is_super_admin( $me ) && get_userdata( (int) $sent ) ) {
			return (int) $sent;
		}
		return $me;
	}

	/** Records who did what. Never throws: a failed log must not break the action. */
	public static function audit( $action, $site = '', $target = '', $detail = array(), $user_id = null ) {
		global $wpdb;
		$wpdb->insert(
			self::table( 'audit' ),
			array(
				'at'      => self::now(),
				'user_id' => null === $user_id ? self::actor() : (int) $user_id,
				'action'  => substr( $action, 0, 60 ),
				'site'    => substr( (string) $site, 0, 60 ),
				'target'  => substr( (string) $target, 0, 190 ),
				'detail'  => $detail ? wp_json_encode( $detail ) : null,
			)
		);
	}

	/** A JSON body field, or the default. */
	public static function param( $request, $key, $default = null ) {
		$body = $request->get_json_params();
		if ( is_array( $body ) && array_key_exists( $key, $body ) ) {
			return $body[ $key ];
		}
		$value = $request->get_param( $key );
		return null === $value ? $default : $value;
	}

	/** The network's main site id. */
	public static function main_site() {
		return (int) get_main_site_id();
	}
}
