<?php
// TEMPORARY local debugging helper. Deleted after use; never shipped.
ini_set( 'display_errors', '1' );
error_reporting( E_ALL );
require dirname( __DIR__ ) . '/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/plugin.php';
header( 'Content-Type: text/plain' );
echo is_multisite() ? "multisite\n" : "NOT multisite\n";
try {
	$r = activate_plugin( 'sw-consultation/sw-consultation.php', '', true );
	echo is_wp_error( $r ) ? 'activate failed: ' . $r->get_error_message() . "\n" : "activated\n";
	echo 'active for network: ' . ( is_plugin_active_for_network( 'sw-consultation/sw-consultation.php' ) ? 'yes' : 'no' ) . "\n";
	$u = get_user_by( 'login', 'openplan-app' );
	if ( ! $u ) {
		$id = wp_insert_user( array( 'user_login' => 'openplan-app', 'user_email' => 'app@openplan.test', 'user_pass' => wp_generate_password( 40 ), 'display_name' => 'Openplan app' ) );
		grant_super_admin( $id );
		$u = get_userdata( $id );
	}
	echo 'app user super admin: ' . ( is_super_admin( $u->ID ) ? 'yes' : 'no' ) . "\n";
	list( $pw ) = WP_Application_Passwords::create_new_application_password( $u->ID, array( 'name' => 'Openplan frontend ' . time() ) );
	file_put_contents( '/secrets/app-password.txt', $pw );
	echo "app password written\n";
} catch ( Throwable $e ) {
	echo 'ERROR: ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine() . "\n";
}
