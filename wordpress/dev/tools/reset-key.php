<?php
// LOCAL TESTING ONLY (mounted from wordpress/dev/tools, never part of the plugin):
// makes a password-reset key for a test account, standing in for the email.
require dirname( __DIR__ ) . '/wp-load.php';
header( 'Content-Type: application/json' );
if ( 'local' !== wp_get_environment_type() ) { http_response_code( 403 ); exit; }
$user = get_user_by( 'email', isset( $_GET['email'] ) ? sanitize_email( wp_unslash( $_GET['email'] ) ) : '' );
echo wp_json_encode( $user ? array( 'login' => $user->user_login, 'key' => get_password_reset_key( $user ) ) : null );
