<?php
/**
 * Accounts for the app: checking passwords, the account as the app sees it,
 * ending every session, and password reset (also used to accept invites).
 *
 * The app signs people in by asking here, then keeps its own session cookie.
 * Each account has a session version; bumping it (password change, "log out
 * everywhere") ends every older session on the app's next check.
 */

defined( 'ABSPATH' ) || exit;

class SWC_Auth {

	const SESSION_META = 'swc_session_version';
	const PENDING_META = 'swc_invite_pending';
	const MAX_FAILS    = 5;
	const LOCK_SECONDS = 900;

	public static function routes() {
		$admin = array( 'SWC_Util', 'network_admin' );
		register_rest_route( SWC_NS, '/auth/login', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'login' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/auth/user/(?P<id>\d+)', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'get_user' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/auth/user/(?P<id>\d+)/logout', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'logout_everywhere' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/auth/reset', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'request_reset' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/auth/reset/confirm', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'confirm_reset' ), 'permission_callback' => $admin ) );
	}

	/** The account as the app sees it. */
	public static function app_user( WP_User $user ) {
		$admin = is_super_admin( $user->ID );
		return array(
			'id'             => (int) $user->ID,
			'email'          => $user->user_email,
			'name'           => $user->display_name && $user->display_name !== $user->user_login ? $user->display_name : '',
			'admin'          => $admin,
			'sites'          => $admin ? array() : SWC_Consultations::slugs_for_user( $user->ID ),
			'sessionVersion' => (int) get_user_meta( $user->ID, self::SESSION_META, true ),
		);
	}

	public static function bump_session_version( $user ) {
		$id = $user instanceof WP_User ? $user->ID : (int) $user;
		update_user_meta( $id, self::SESSION_META, (int) get_user_meta( $id, self::SESSION_META, true ) + 1 );
	}

	private static function find( $login ) {
		$login = trim( (string) $login );
		if ( '' === $login ) {
			return null;
		}
		$user = is_email( $login ) ? get_user_by( 'email', $login ) : get_user_by( 'login', $login );
		return $user instanceof WP_User ? $user : null;
	}

	public static function login( WP_REST_Request $request ) {
		$login    = SWC_Util::param( $request, 'login', '' );
		$password = (string) SWC_Util::param( $request, 'password', '' );
		$ip       = substr( (string) SWC_Util::param( $request, 'ip', '' ), 0, 64 );
		$wrong    = SWC_Util::error( 'bad_login', 'That email and password do not match.', 401 );

		if ( ! is_string( $login ) || '' === trim( $login ) || '' === $password || strlen( $password ) > 4096 ) {
			return $wrong;
		}
		if ( $ip && ! SWC_Util::hit( 'login-ip:' . $ip, 30, self::LOCK_SECONDS ) ) {
			return SWC_Util::error( 'locked', 'Too many attempts. Wait 15 minutes and try again.', 429 );
		}

		$user = self::find( $login );
		if ( ! $user ) {
			/* Same work and same answer whether or not the account exists. */
			wp_check_password( $password, '$P$BxxxxxxxxxxxxxxxxxxxxxxxxxxxxxX' );
			return $wrong;
		}

		$lock_key = 'swc_fails_' . $user->ID;
		$fails    = (int) get_site_transient( $lock_key );
		if ( $fails >= self::MAX_FAILS ) {
			return SWC_Util::error( 'locked', 'After 5 wrong passwords this account is paused for 15 minutes.', 429 );
		}

		if ( get_user_meta( $user->ID, self::PENDING_META, true ) || ! wp_check_password( $password, $user->user_pass, $user->ID ) ) {
			set_site_transient( $lock_key, $fails + 1, self::LOCK_SECONDS );
			SWC_Util::audit( 'sign_in_failed', '', $user->user_email, array( 'ip' => $ip ), $user->ID );
			return $wrong;
		}

		delete_site_transient( $lock_key );
		SWC_Util::audit( 'sign_in', '', $user->user_email, array( 'ip' => $ip ), $user->ID );
		return self::app_user( $user );
	}

	public static function get_user( WP_REST_Request $request ) {
		$user = get_userdata( (int) $request['id'] );
		if ( ! $user ) {
			return SWC_Util::error( 'no_user', 'No such account.', 404 );
		}
		return self::app_user( $user );
	}

	public static function logout_everywhere( WP_REST_Request $request ) {
		$user = get_userdata( (int) $request['id'] );
		if ( ! $user ) {
			return SWC_Util::error( 'no_user', 'No such account.', 404 );
		}
		self::bump_session_version( $user );
		SWC_Util::audit( 'log_out_everywhere', '', $user->user_email, array(), $user->ID );
		return array( 'sessionVersion' => (int) get_user_meta( $user->ID, self::SESSION_META, true ) );
	}

	/**
	 * The app's address for links in emails, as an origin only (no path tricks).
	 * When wp-config.php defines SWC_APP_URL, that address is always used and the
	 * one sent with the request is ignored, so even a caller holding the app
	 * password cannot send reset or invite links to another server.
	 */
	public static function app_url( $value ) {
		if ( defined( 'SWC_APP_URL' ) && SWC_APP_URL ) {
			$value = SWC_APP_URL;
		}
		$url = esc_url_raw( (string) $value, array( 'http', 'https' ) );
		$parts = wp_parse_url( $url );
		if ( ! $url || empty( $parts['host'] ) ) {
			return null;
		}
		return $parts['scheme'] . '://' . $parts['host'] . ( isset( $parts['port'] ) ? ':' . $parts['port'] : '' );
	}

	/** Emails a link to set a password; `$invite` changes the wording. Returns whether the email went. */
	public static function send_password_link( WP_User $user, $app, $invite = false, $site_name = '' ) {
		$key = get_password_reset_key( $user );
		if ( is_wp_error( $key ) ) {
			return false;
		}
		$link = $app . '/reset-password?login=' . rawurlencode( $user->user_login ) . '&key=' . rawurlencode( $key ) . ( $invite ? '&invite=1' : '' );
		if ( $invite ) {
			$subject = $site_name ? sprintf( 'You have been invited to %s on Openplan', $site_name ) : 'You have been invited to Openplan';
			$body    = "Hello,\n\nYou have been given access to " . ( $site_name ? $site_name : 'a consultation' ) . " on Openplan, Smiling Wolf's consultation platform.\n\nChoose your password here (the link works once, for 24 hours):\n" . $link . "\n\nThen log in with this email address.\n\nIf you were not expecting this, you can ignore this email.\n";
		} else {
			$subject = 'Choose a new Openplan password';
			$body    = "Hello,\n\nSomeone asked to reset the password for this email address on Openplan.\n\nChoose a new password here (the link works once, for 24 hours):\n" . $link . "\n\nIf you did not ask for this, you can ignore this email; your password has not changed.\n";
		}
		return (bool) wp_mail( $user->user_email, $subject, $body );
	}

	/** Always answers the same way, whether or not the account exists. */
	public static function request_reset( WP_REST_Request $request ) {
		$login = (string) SWC_Util::param( $request, 'login', '' );
		$ip    = substr( (string) SWC_Util::param( $request, 'ip', '' ), 0, 64 );
		$app   = self::app_url( SWC_Util::param( $request, 'appUrl', '' ) );
		if ( ! $app ) {
			return SWC_Util::error( 'bad_app_url', 'The app address is missing.', 400 );
		}
		if ( ( $ip && ! SWC_Util::hit( 'reset-ip:' . $ip, 10, HOUR_IN_SECONDS ) ) || ! SWC_Util::hit( 'reset-login:' . strtolower( $login ), 3, HOUR_IN_SECONDS ) ) {
			return array( 'ok' => true );
		}
		$user = self::find( $login );
		if ( $user ) {
			self::send_password_link( $user, $app );
			SWC_Util::audit( 'password_reset_requested', '', $user->user_email, array( 'ip' => $ip ), $user->ID );
		}
		return array( 'ok' => true );
	}

	public static function confirm_reset( WP_REST_Request $request ) {
		$login    = (string) SWC_Util::param( $request, 'login', '' );
		$key      = (string) SWC_Util::param( $request, 'key', '' );
		$password = (string) SWC_Util::param( $request, 'password', '' );

		$user = check_password_reset_key( $key, $login );
		if ( is_wp_error( $user ) ) {
			return SWC_Util::error( 'bad_key', 'This link has expired or has already been used. Ask for a new one.', 400 );
		}
		$problem = SWC_Rules::password_problem( $password, $user->user_email );
		if ( $problem ) {
			return SWC_Util::error( 'weak_password', $problem, 400 );
		}
		reset_password( $user, $password );
		delete_user_meta( $user->ID, self::PENDING_META );
		delete_site_transient( 'swc_fails_' . $user->ID );
		SWC_Util::audit( 'password_set', '', $user->user_email, array(), $user->ID );
		return array( 'ok' => true, 'email' => $user->user_email );
	}
}
