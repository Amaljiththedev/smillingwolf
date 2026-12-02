<?php
/**
 * What visitors send from a published consultation: survey answers, map
 * comments and reactions to proposals. Browsers never call WordPress: the
 * app receives the visitor's request, then passes it on here with an
 * anonymous visitor id (a hash of their address). Each submission is checked
 * against the published page, so only real questions, answers and proposals
 * are stored. Comments wait for moderation.
 */

defined( 'ABSPATH' ) || exit;

class SWC_Public {

	public static function routes() {
		$admin = array( 'SWC_Util', 'network_admin' );
		$slug  = '(?P<slug>[a-z0-9-]{1,40})';
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/public/comments', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'approved_comments' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/submit/response', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'response' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/submit/comment', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'comment' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/submit/reaction', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'reaction' ), 'permission_callback' => $admin ) );
	}

	/** The consultation, if visitors may use it now. */
	private static function open( WP_REST_Request $request ) {
		$row = SWC_Consultations::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		if ( empty( $row['published'] ) || ! SWC_Rules::is_open_to_visitors( SWC_Consultations::client_of( $row ) ) ) {
			return SWC_Util::error( 'closed', 'This consultation is not taking responses.', 403 );
		}
		return $row;
	}

	/** The visitor id the app sent, salted again here so it never matches across systems. */
	private static function visitor( WP_REST_Request $request ) {
		$sent = (string) SWC_Util::param( $request, 'visitor', '' );
		if ( ! preg_match( '/^[a-f0-9]{16,128}$/', $sent ) ) {
			return null;
		}
		return hash_hmac( 'sha256', $sent, wp_salt( 'auth' ) );
	}

	private static function limited( $visitor, $slug, $what, $limit ) {
		return ! SWC_Util::hit( "visit:$what:$slug:$visitor", $limit, HOUR_IN_SECONDS );
	}

	public static function approved_comments( WP_REST_Request $request ) {
		global $wpdb;
		$row = self::open( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'comments' ) . " WHERE consultation_id = %d AND status = 'approved' ORDER BY created_at DESC LIMIT 500", (int) $row['id'] ), ARRAY_A );
		$out  = array();
		foreach ( $rows as $c ) {
			$j     = SWC_Results::comment_json( $c );
			$out[] = array( 'id' => $j['id'], 'lat' => $j['lat'], 'lng' => $j['lng'], 'place' => $j['place'], 'topic' => $j['topic'], 'body' => $j['body'], 'date' => $j['date'] );
		}
		return $out;
	}

	public static function response( WP_REST_Request $request ) {
		global $wpdb;
		$row = self::open( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$visitor = self::visitor( $request );
		if ( ! $visitor ) {
			return SWC_Util::error( 'invalid', 'Missing visitor id.', 400 );
		}
		if ( self::limited( $visitor, $row['slug'], 'response', 5 ) ) {
			return SWC_Util::error( 'too_many', 'Thank you, we already have your answers.', 429 );
		}
		$questions = SWC_Results::questions( $row );
		$sent      = SWC_Util::param( $request, 'answers', array() );
		$answers   = array();
		if ( is_array( $sent ) ) {
			foreach ( $sent as $key => $value ) {
				if ( isset( $questions[ $key ] ) && is_string( $value ) && in_array( $value, $questions[ $key ]['answers'], true ) ) {
					$answers[ $key ] = $value;
				}
			}
		}
		if ( ! $answers ) {
			return SWC_Util::error( 'invalid', 'Choose an answer first.', 400 );
		}
		$postcode = strtoupper( preg_replace( '/[^A-Za-z0-9]/', '', (string) SWC_Util::param( $request, 'postcode', '' ) ) );
		/* Only the district (the first half) is kept, never the full postcode. */
		if ( preg_match( '/^([A-Z]{1,2}[0-9][A-Z0-9]?)[0-9][A-Z]{2}$/', $postcode, $m ) ) {
			$district = $m[1];
		} elseif ( preg_match( '/^[A-Z]{1,2}[0-9][A-Z0-9]?$/', $postcode ) ) {
			$district = $postcode;
		} else {
			$district = '';
		}
		$age      = (string) SWC_Util::param( $request, 'ageBand', '' );
		$conn     = (string) SWC_Util::param( $request, 'connection', '' );

		$wpdb->insert(
			SWC_Util::table( 'responses' ),
			array(
				'consultation_id' => (int) $row['id'],
				'created_at'      => SWC_Util::now(),
				'source'          => 'web',
				'answers'         => wp_json_encode( $answers ),
				'postcode'        => $district,
				'age_band'        => array_key_exists( $age, SWC_Results::AGE_BANDS ) ? $age : '',
				'connection'      => array_key_exists( $conn, SWC_Results::CONNECTIONS ) ? $conn : '',
				'visitor'         => $visitor,
			)
		);
		return new WP_REST_Response( array( 'ok' => true ), 201 );
	}

	public static function comment( WP_REST_Request $request ) {
		global $wpdb;
		$row = self::open( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$visitor = self::visitor( $request );
		if ( ! $visitor ) {
			return SWC_Util::error( 'invalid', 'Missing visitor id.', 400 );
		}
		if ( self::limited( $visitor, $row['slug'], 'comment', 10 ) ) {
			return SWC_Util::error( 'too_many', 'That is a lot of comments in an hour. Thank you; try again later.', 429 );
		}
		$body = SWC_Util::text( SWC_Util::param( $request, 'body', '' ), 1000 );
		if ( mb_strlen( $body ) < 3 ) {
			return SWC_Util::error( 'invalid', 'Write a comment first.', 400 );
		}
		$place = 'plan' === SWC_Util::param( $request, 'place' ) ? 'plan' : 'map';
		$lat   = (float) SWC_Util::param( $request, 'lat', 0 );
		$lng   = (float) SWC_Util::param( $request, 'lng', 0 );
		$valid = 'plan' === $place ? ( $lat >= 0 && $lat <= 100 && $lng >= 0 && $lng <= 100 ) : ( $lat >= -90 && $lat <= 90 && $lng >= -180 && $lng <= 180 );
		if ( ! $valid ) {
			return SWC_Util::error( 'invalid', 'Place the pin on the map first.', 400 );
		}
		$sentiment = SWC_Util::param( $request, 'sentiment', '' );
		$wpdb->insert(
			SWC_Util::table( 'comments' ),
			array(
				'consultation_id' => (int) $row['id'],
				'created_at'      => SWC_Util::now(),
				'lat'             => $lat,
				'lng'             => $lng,
				'place'           => $place,
				'topic'           => SWC_Util::line( SWC_Util::param( $request, 'topic', '' ), 40 ),
				'theme'           => '',
				'sentiment'       => in_array( $sentiment, array( 'pos', 'neg' ), true ) ? $sentiment : '',
				'body'            => $body,
				'status'          => 'pending',
				'visitor'         => $visitor,
			)
		);
		return new WP_REST_Response( array( 'ok' => true, 'status' => 'pending' ), 201 );
	}

	public static function reaction( WP_REST_Request $request ) {
		global $wpdb;
		$row = self::open( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$visitor = self::visitor( $request );
		if ( ! $visitor ) {
			return SWC_Util::error( 'invalid', 'Missing visitor id.', 400 );
		}
		if ( self::limited( $visitor, $row['slug'], 'reaction', 60 ) ) {
			return SWC_Util::error( 'too_many', 'Please slow down.', 429 );
		}
		$item  = (string) SWC_Util::param( $request, 'item', '' );
		$value = SWC_Util::param( $request, 'value' );
		if ( ! array_key_exists( $item, SWC_Results::proposals( $row ) ) || ! in_array( $value, array( 'like', 'unsure', 'dislike' ), true ) ) {
			return SWC_Util::error( 'invalid', 'Unknown proposal or reaction.', 400 );
		}
		$table    = SWC_Util::table( 'reactions' );
		$existing = $wpdb->get_var( $wpdb->prepare( "SELECT id FROM $table WHERE consultation_id = %d AND item = %s AND visitor = %s", (int) $row['id'], $item, $visitor ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		if ( $existing ) {
			/* One reaction per visitor per proposal: changing your mind replaces it. */
			$wpdb->update( $table, array( 'value' => $value, 'created_at' => SWC_Util::now() ), array( 'id' => (int) $existing ) );
		} else {
			$wpdb->insert( $table, array( 'consultation_id' => (int) $row['id'], 'item' => $item, 'value' => $value, 'created_at' => SWC_Util::now(), 'visitor' => $visitor ) );
		}
		return array( 'ok' => true );
	}
}
