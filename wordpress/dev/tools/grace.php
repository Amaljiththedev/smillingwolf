<?php
// LOCAL TESTING ONLY: moves a client's grace start back in time, to test the warning period.
require dirname( __DIR__ ) . '/wp-load.php';
header( 'Content-Type: application/json' );
if ( 'local' !== wp_get_environment_type() ) { http_response_code( 403 ); exit; }
global $wpdb;
$id = isset( $_GET['id'] ) ? (int) $_GET['id'] : 0;
$wpdb->update( $wpdb->base_prefix . 'swc_clients', array( 'status' => 'past_due', 'grace_from' => gmdate( 'Y-m-d', time() - 45 * DAY_IN_SECONDS ) ), array( 'id' => $id ) );
echo wp_json_encode( array( 'ok' => true ) );
