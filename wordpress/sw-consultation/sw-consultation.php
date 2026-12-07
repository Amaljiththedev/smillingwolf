<?php
/**
 * Plugin Name:       SW Consultation
 * Description:       Back end for Openplan, Smiling Wolf's consultation website platform: accounts, clients, consultations, pages, results, invoices and domains, over a REST API used by the Openplan app.
 * Version:           1.0.1
 * Requires at least: 6.4
 * Requires PHP:      7.4
 * Network:           true
 * Author:            Smiling Wolf
 * License:           Proprietary
 * Text Domain:       sw-consultation
 *
 * Runs on a WordPress multisite network and must be network-activated.
 *
 * The Openplan app (Next.js) is the only thing that calls the private routes,
 * server to server, signed in as a network admin with an application
 * password. Visitors' answers, comments and reactions arrive through the
 * public routes (rate-limited, no sign-in). REST namespace: swc/v1.
 *
 * Data model (network-wide tables, see includes/class-schema.php):
 *   clients        a paying organisation; each has one WordPress site
 *   consultations  a consultation website; lives in its client's WordPress site
 *   invoices       per client
 *   responses, comments, reactions   what visitors sent, per consultation
 *   audit          who did what
 */

defined( 'ABSPATH' ) || exit;

define( 'SWC_VERSION', '1.0.1' );
define( 'SWC_DIR', __DIR__ );
define( 'SWC_NS', 'swc/v1' );

require_once SWC_DIR . '/includes/class-util.php';
require_once SWC_DIR . '/includes/class-schema.php';
require_once SWC_DIR . '/includes/class-rules.php';
require_once SWC_DIR . '/includes/class-auth.php';
require_once SWC_DIR . '/includes/class-clients.php';
require_once SWC_DIR . '/includes/class-consultations.php';
require_once SWC_DIR . '/includes/class-people.php';
require_once SWC_DIR . '/includes/class-results.php';
require_once SWC_DIR . '/includes/class-public.php';

register_activation_hook( __FILE__, array( 'SWC_Schema', 'install' ) );
add_action( 'plugins_loaded', array( 'SWC_Schema', 'maybe_upgrade' ) );

add_action(
	'rest_api_init',
	static function () {
		SWC_Auth::routes();
		SWC_Clients::routes();
		SWC_Consultations::routes();
		SWC_People::routes();
		SWC_Results::routes();
		SWC_Public::routes();
	}
);

/* Application passwords on a local development copy without HTTPS. */
add_filter(
	'wp_is_application_passwords_available',
	static function ( $available ) {
		return $available || 'local' === wp_get_environment_type();
	}
);

/* Session version bumps when a password changes anywhere, so the app ends older sessions. */
add_action( 'after_password_reset', array( 'SWC_Auth', 'bump_session_version' ) );
add_action(
	'profile_update',
	static function ( $user_id, $old_user ) {
		$user = get_userdata( $user_id );
		if ( $user && $old_user && $user->user_pass !== $old_user->user_pass ) {
			SWC_Auth::bump_session_version( $user );
		}
	},
	10,
	2
);
