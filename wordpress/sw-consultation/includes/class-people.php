<?php
/**
 * Who can open a consultation: the members of its WordPress site. With one
 * site per client (decision 6), a member of a client's site can open all of
 * that client's consultations. Network admins can open everything and are
 * not listed.
 */

defined( 'ABSPATH' ) || exit;

class SWC_People {

	const ROLE = 'editor';

	public static function routes() {
		$admin = array( 'SWC_Util', 'network_admin' );
		$slug  = '(?P<slug>[a-z0-9-]{1,40})';
		register_rest_route(
			SWC_NS,
			'/network/sites/' . $slug . '/people',
			array(
				array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'list_people' ), 'permission_callback' => $admin ),
				array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'invite' ), 'permission_callback' => $admin ),
			)
		);
		register_rest_route( SWC_NS, '/network/sites/' . $slug . '/people/(?P<id>\d+)', array( 'methods' => 'DELETE', 'callback' => array( __CLASS__, 'remove' ), 'permission_callback' => $admin ) );
	}

	public static function person( WP_User $user ) {
		return array(
			'id'      => (int) $user->ID,
			'email'   => $user->user_email,
			'name'    => $user->display_name && $user->display_name !== $user->user_login ? $user->display_name : '',
			'pending' => (bool) get_user_meta( $user->ID, SWC_Auth::PENDING_META, true ),
		);
	}

	public static function list_people( WP_REST_Request $request ) {
		$row = SWC_Consultations::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$users = get_users( array( 'blog_id' => (int) $row['blog_id'], 'orderby' => 'registered', 'order' => 'ASC' ) );
		$out   = array();
		foreach ( $users as $user ) {
			if ( ! is_super_admin( $user->ID ) ) {
				$out[] = self::person( $user );
			}
		}
		return $out;
	}

	/** A login name from an email address, unique in the network. */
	private static function login_for( $email ) {
		$base  = sanitize_user( strtolower( strtok( $email, '@' ) ), true );
		$base  = $base ? substr( $base, 0, 50 ) : 'user';
		$login = $base;
		for ( $n = 2; username_exists( $login ); $n++ ) {
			$login = $base . $n;
		}
		return $login;
	}

	public static function invite( WP_REST_Request $request ) {
		$row = SWC_Consultations::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$email   = strtolower( trim( (string) SWC_Util::param( $request, 'email', '' ) ) );
		$name    = SWC_Util::line( SWC_Util::param( $request, 'name', '' ), 80 );
		$inviter = (int) SWC_Util::param( $request, 'inviter', 0 );
		$app     = esc_url_raw( (string) SWC_Util::param( $request, 'appUrl', '' ), array( 'http', 'https' ) );

		if ( ! SWC_Util::is_email( $email ) ) {
			return SWC_Util::error( 'bad_email', 'Enter an email address like name@council.gov.uk.', 400 );
		}
		if ( ! $app ) {
			return SWC_Util::error( 'bad_app_url', 'The app address is missing.', 400 );
		}
		if ( ! SWC_Util::hit( 'invite:' . $inviter, 30, HOUR_IN_SECONDS ) ) {
			return SWC_Util::error( 'too_many', 'That is a lot of invites in an hour. Wait a while and try again.', 429 );
		}

		$blog = (int) $row['blog_id'];
		$user = get_user_by( 'email', $email );
		$new  = false;
		if ( ! $user ) {
			$id = wp_insert_user(
				array(
					'user_login'   => self::login_for( $email ),
					'user_email'   => $email,
					'user_pass'    => wp_generate_password( 32, true, true ),
					'display_name' => $name,
					'first_name'   => $name,
					'role'         => '',
				)
			);
			if ( is_wp_error( $id ) ) {
				return SWC_Util::error( 'invite_failed', 'Could not create the account: ' . $id->get_error_message(), 500 );
			}
			/* Not a member of the main site: people only see what they are invited to. */
			remove_user_from_blog( $id, SWC_Util::main_site() );
			update_user_meta( $id, SWC_Auth::PENDING_META, 1 );
			$user = get_userdata( $id );
			$new  = true;
		} elseif ( $name && ( ! $user->display_name || $user->display_name === $user->user_login ) ) {
			wp_update_user( array( 'ID' => $user->ID, 'display_name' => $name ) );
		}

		if ( ! is_user_member_of_blog( $user->ID, $blog ) ) {
			add_user_to_blog( $blog, $user->ID, self::ROLE );
		}

		$app = untrailingslashit( $app );
		if ( $new || get_user_meta( $user->ID, SWC_Auth::PENDING_META, true ) ) {
			$emailed = SWC_Auth::send_password_link( $user, $app, true, $row['name'] );
		} else {
			$emailed = (bool) wp_mail(
				$user->user_email,
				sprintf( 'You can now open %s on Openplan', $row['name'] ),
				"Hello,\n\nYou have been given access to " . $row['name'] . " on Openplan, Smiling Wolf's consultation platform.\n\nLog in with your usual password:\n" . $app . "/login\n"
			);
		}
		SWC_Util::audit( 'person_invited', $row['slug'], $email, array( 'new' => $new, 'emailed' => $emailed ), $inviter );
		return array( 'person' => self::person( get_userdata( $user->ID ) ), 'emailed' => $emailed );
	}

	public static function remove( WP_REST_Request $request ) {
		$row = SWC_Consultations::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$user = get_userdata( (int) $request['id'] );
		if ( ! $user || ! is_user_member_of_blog( $user->ID, (int) $row['blog_id'] ) ) {
			return SWC_Util::error( 'no_person', 'That person cannot open this site.', 404 );
		}
		if ( is_super_admin( $user->ID ) ) {
			return SWC_Util::error( 'forbidden', 'The Smiling Wolf team always has access.', 403 );
		}
		/* The app reads what each person may open on every request, so access stops at once. */
		remove_user_from_blog( $user->ID, (int) $row['blog_id'] );
		SWC_Util::audit( 'person_removed', $row['slug'], $user->user_email );
		return array( 'ok' => true );
	}
}
