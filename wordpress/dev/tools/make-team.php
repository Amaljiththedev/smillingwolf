<?php
// LOCAL TESTING ONLY: a Smiling Wolf team account (network admin) to sign in to the app with.
// Its password is written to /secrets/team-password.txt and never printed.
require dirname( __DIR__ ) . '/wp-load.php';
header( 'Content-Type: text/plain' );
if ( 'local' !== wp_get_environment_type() ) { http_response_code( 403 ); exit; }
$pw = wp_generate_password( 20, false );
$u  = get_user_by( 'email', 'team@openplan.test' );
if ( $u ) { wp_set_password( $pw, $u->ID ); } else { $id = wp_insert_user( array( 'user_login' => 'team', 'user_email' => 'team@openplan.test', 'user_pass' => $pw, 'display_name' => 'Team Tester' ) ); grant_super_admin( $id ); }
file_put_contents( '/secrets/team-password.txt', $pw );
echo "team account ready\n";
