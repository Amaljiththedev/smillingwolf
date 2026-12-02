<?php
/**
 * Results for the app's dashboard, moderation and downloads, worked out from
 * what visitors sent (responses, comments, reactions) and the consultation's
 * published page (its survey questions and proposals).
 *
 * The shapes match DashboardData and Comment in the app's lib/consultation.ts.
 */

defined( 'ABSPATH' ) || exit;

class SWC_Results {

	const THEMES = array(
		'traffic'      => 'Traffic and congestion',
		'parking'      => 'Parking',
		'green_space'  => 'Green space',
		'housing'      => 'Housing and affordability',
		'heritage'     => 'Heritage and character',
		'construction' => 'Construction disruption',
		'transport'    => 'Public transport',
		'safety'       => 'Safety and lighting',
		'local_shops'  => 'Local shops and jobs',
	);

	const AGE_BANDS = array(
		'under_18' => 'Under 18',
		'18_24'    => '18 to 24',
		'25_34'    => '25 to 34',
		'35_44'    => '35 to 44',
		'45_54'    => '45 to 54',
		'55_64'    => '55 to 64',
		'65_plus'  => '65 and over',
		''         => 'Prefer not to say',
	);

	const CONNECTIONS = array(
		'live'     => 'I live nearby',
		'work'     => 'I work nearby',
		'study'    => 'I study nearby',
		'visit'    => 'I visit the area',
		'business' => 'I run a business nearby',
		''         => 'Not given',
	);

	const SCALE = array(
		'strongly_oppose'  => 'Strongly oppose',
		'oppose'           => 'Oppose',
		'neutral'          => 'Neither',
		'support'          => 'Support',
		'strongly_support' => 'Strongly support',
	);

	public static function routes() {
		$admin = array( 'SWC_Util', 'network_admin' );
		$slug  = '(?P<slug>[a-z0-9-]{1,40})';
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/dashboard', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'dashboard' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/comments', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'comments' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/comments/(?P<id>\d+)', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'moderate' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/export/(?P<type>responses|comments|reactions)', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'export' ), 'permission_callback' => $admin ) );
	}

	/* ---------- The published page: what visitors were asked ---------- */

	/** The page visitors see (published, or the draft before first publish). */
	public static function page_blocks( array $row ) {
		$json = $row['published'] ? $row['published'] : $row['draft'];
		$page = $json ? json_decode( $json, true ) : null;
		return is_array( $page ) && isset( $page['blocks'] ) && is_array( $page['blocks'] ) ? $page['blocks'] : array();
	}

	/** Survey blocks: key => [question, answers[]]. */
	public static function questions( array $row ) {
		$out = array();
		foreach ( self::page_blocks( $row ) as $block ) {
			if ( 'survey' !== $block['kind'] ) {
				continue;
			}
			$props   = $block['props'];
			$answers = isset( $props['answers'] ) && is_array( $props['answers'] ) ? array_values( array_filter( array_map( 'strval', $props['answers'] ), 'strlen' ) ) : array();
			$out[ (string) $block['id'] ] = array(
				'question' => isset( $props['question'] ) ? (string) $props['question'] : 'Question',
				'answers'  => $answers,
			);
		}
		return $out;
	}

	/** Proposal cards visitors can react to: "{blockId}:{index}" => title. */
	public static function proposals( array $row ) {
		$out = array();
		foreach ( self::page_blocks( $row ) as $block ) {
			if ( 'proposals' !== $block['kind'] || empty( $block['props']['cards'] ) || ! is_array( $block['props']['cards'] ) ) {
				continue;
			}
			foreach ( array_values( $block['props']['cards'] ) as $i => $card ) {
				$title = is_array( $card ) && isset( $card['title'] ) ? (string) $card['title'] : '';
				$out[ $block['id'] . ':' . $i ] = '' !== $title ? $title : 'Proposal ' . ( $i + 1 );
			}
		}
		return $out;
	}

	/* ---------- Reading rows ---------- */

	private static function range_sql( WP_REST_Request $request, $column ) {
		global $wpdb;
		$sql  = '';
		$from = $request->get_param( 'from' );
		$to   = $request->get_param( 'to' );
		if ( SWC_Util::is_day( $from ) ) {
			$sql .= $wpdb->prepare( " AND $column >= %s", $from . ' 00:00:00' ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		}
		if ( SWC_Util::is_day( $to ) ) {
			$sql .= $wpdb->prepare( " AND $column <= %s", $to . ' 23:59:59' ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		}
		return $sql;
	}

	private static function rows( $table, array $row, WP_REST_Request $request, $extra = '' ) {
		global $wpdb;
		$sql = $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( $table ) . ' WHERE consultation_id = %d', (int) $row['id'] ) . self::range_sql( $request, 'created_at' ) . $extra . ' ORDER BY created_at ASC, id ASC';
		return $wpdb->get_results( $sql, ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
	}

	public static function comment_json( array $c ) {
		return array(
			'id'         => (int) $c['id'],
			'lat'        => (float) $c['lat'],
			'lng'        => (float) $c['lng'],
			'place'      => 'plan' === $c['place'] ? 'plan' : 'map',
			'topic'      => $c['topic'],
			'theme'      => $c['theme'],
			'themeLabel' => isset( self::THEMES[ $c['theme'] ] ) ? self::THEMES[ $c['theme'] ] : '',
			'sentiment'  => in_array( $c['sentiment'], array( 'pos', 'neg' ), true ) ? $c['sentiment'] : '',
			'body'       => $c['body'],
			'status'     => $c['status'],
			'date'       => substr( $c['created_at'], 0, 10 ),
		);
	}

	private static function groups( array $responses, $field, array $labels ) {
		$counts = array_fill_keys( array_keys( $labels ), 0 );
		foreach ( $responses as $r ) {
			$key = isset( $labels[ $r[ $field ] ] ) ? $r[ $field ] : '';
			++$counts[ $key ];
		}
		$out = array();
		foreach ( $labels as $key => $label ) {
			$out[] = array( 'key' => (string) $key, 'label' => $label, 'count' => $counts[ $key ] );
		}
		return $out;
	}

	/* ---------- Routes ---------- */

	public static function dashboard( WP_REST_Request $request ) {
		$row = SWC_Consultations::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$responses = self::rows( 'responses', $row, $request );
		$comments  = self::rows( 'comments', $row, $request, " AND status <> 'rejected'" );
		$reactions = self::rows( 'reactions', $row, $request );

		/* Responses per day. */
		$days = array();
		foreach ( $responses as $r ) {
			$day          = substr( $r['created_at'], 0, 10 );
			$days[ $day ] = ( isset( $days[ $day ] ) ? $days[ $day ] : 0 ) + 1;
		}
		ksort( $days );
		$timeline = array();
		foreach ( $days as $day => $count ) {
			$timeline[] = array( 'date' => $day, 'count' => $count );
		}

		/* Survey questions with counted answers. */
		$questionnaire = array();
		$n             = 0;
		foreach ( self::questions( $row ) as $key => $q ) {
			++$n;
			$counts = array_fill_keys( $q['answers'], 0 );
			$total  = 0;
			foreach ( $responses as $r ) {
				$answers = json_decode( $r['answers'], true );
				$value   = is_array( $answers ) && isset( $answers[ $key ] ) ? $answers[ $key ] : null;
				if ( is_string( $value ) && array_key_exists( $value, $counts ) ) {
					++$counts[ $value ];
					++$total;
				}
			}
			$choices = array();
			foreach ( $counts as $label => $count ) {
				$choices[] = array( 'key' => sanitize_title( $label ), 'label' => (string) $label, 'count' => $count, 'pct' => $total ? (int) round( 100 * $count / $total ) : 0 );
			}
			$questionnaire[] = array(
				'key'         => (string) $key,
				'code'        => 'Question ' . $n,
				'text'        => $q['question'],
				'hint'        => '',
				'demographic' => '',
				'type'        => 'choice',
				'kind'        => 'choice',
				'total'       => $total,
				'choices'     => $choices,
				'notes'       => 0,
				'latest'      => array(),
			);
		}

		/* Like, unsure and dislike for each proposal card. */
		$labels = self::proposals( $row );
		$tally  = array();
		foreach ( $reactions as $r ) {
			if ( ! isset( $tally[ $r['item'] ] ) ) {
				$tally[ $r['item'] ] = array( 'like' => 0, 'unsure' => 0, 'dislike' => 0 );
			}
			if ( isset( $tally[ $r['item'] ][ $r['value'] ] ) ) {
				++$tally[ $r['item'] ][ $r['value'] ];
			}
		}
		$reaction_list = array();
		foreach ( $labels + array_fill_keys( array_keys( $tally ), '' ) as $key => $label ) {
			$t               = isset( $tally[ $key ] ) ? $tally[ $key ] : array( 'like' => 0, 'unsure' => 0, 'dislike' => 0 );
			$reaction_list[] = array( 'key' => (string) $key, 'label' => '' !== $label ? $label : (string) $key ) + $t;
		}

		/* Comments by theme. */
		$theme_counts = array();
		foreach ( $comments as $c ) {
			if ( $c['theme'] && isset( self::THEMES[ $c['theme'] ] ) ) {
				$theme_counts[ $c['theme'] ] = ( isset( $theme_counts[ $c['theme'] ] ) ? $theme_counts[ $c['theme'] ] : 0 ) + 1;
			}
		}
		arsort( $theme_counts );
		$themes = array();
		foreach ( $theme_counts as $key => $count ) {
			$themes[] = array( 'key' => $key, 'label' => self::THEMES[ $key ], 'count' => $count );
		}

		/* Postcode districts, most common first. */
		$districts = array();
		foreach ( $responses as $r ) {
			$d               = $r['postcode'] ? strtoupper( $r['postcode'] ) : '';
			$districts[ $d ] = ( isset( $districts[ $d ] ) ? $districts[ $d ] : 0 ) + 1;
		}
		arsort( $districts );
		$postcodes = array();
		foreach ( array_slice( $districts, 0, 12, true ) as $d => $count ) {
			$postcodes[] = array( 'label' => '' === $d ? 'Not given' : (string) $d, 'count' => $count );
		}

		$pending = 0;
		foreach ( $comments as $c ) {
			if ( 'pending' === $c['status'] ) {
				++$pending;
			}
		}
		$place = 'map';
		foreach ( self::page_blocks( $row ) as $block ) {
			if ( 'map' === $block['kind'] && isset( $block['props']['basemap'] ) && 'plan' === $block['props']['basemap'] ) {
				$place = 'plan';
			}
		}

		return array(
			'summary'       => array(
				'responses'        => count( $responses ),
				'support_pct'      => null,
				'reactions'        => count( $reactions ),
				'comments'         => count( $comments ),
				'pending_comments' => $pending,
				'written'          => count( $comments ),
				'signups'          => null,
			),
			'timeline'      => $timeline,
			'support'       => array( 'scale' => self::SCALE, 'proposals' => array() ),
			'themes'        => $themes,
			'respondents'   => array(
				'age_band'   => self::groups( $responses, 'age_band', self::AGE_BANDS ),
				'connection' => self::groups( $responses, 'connection', self::CONNECTIONS ),
				'postcode'   => $postcodes,
			),
			'reactions'     => $reaction_list,
			'questionnaire' => $questionnaire,
			'comments'      => array_map( array( __CLASS__, 'comment_json' ), $comments ),
			'themeLabels'   => self::THEMES,
			'site'          => array( 'name' => $row['name'], 'place' => $place, 'centre' => array( 53.4084, -2.1494 ) ),
			'plan'          => null,
			'quotes'        => array(),
		);
	}

	public static function comments( WP_REST_Request $request ) {
		global $wpdb;
		$row = SWC_Consultations::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$status = $request->get_param( 'status' );
		$sql    = $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'comments' ) . ' WHERE consultation_id = %d', (int) $row['id'] );
		if ( in_array( $status, array( 'approved', 'pending', 'rejected' ), true ) ) {
			$sql .= $wpdb->prepare( ' AND status = %s', $status );
		}
		$rows = $wpdb->get_results( $sql . ' ORDER BY created_at DESC, id DESC', ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		return array_map( array( __CLASS__, 'comment_json' ), $rows );
	}

	public static function moderate( WP_REST_Request $request ) {
		global $wpdb;
		$row = SWC_Consultations::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$id      = (int) $request['id'];
		$comment = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'comments' ) . ' WHERE id = %d AND consultation_id = %d', $id, (int) $row['id'] ), ARRAY_A );
		if ( ! $comment ) {
			return SWC_Util::error( 'no_comment', 'That comment no longer exists.', 404 );
		}
		$change = array();
		$status = SWC_Util::param( $request, 'status' );
		$theme  = SWC_Util::param( $request, 'theme' );
		if ( null !== $status ) {
			if ( ! in_array( $status, array( 'approved', 'pending', 'rejected' ), true ) ) {
				return SWC_Util::error( 'invalid', 'Unknown status.', 400 );
			}
			$change['status'] = $status;
		}
		if ( null !== $theme ) {
			if ( '' !== $theme && ! isset( self::THEMES[ $theme ] ) ) {
				return SWC_Util::error( 'invalid', 'Unknown theme.', 400 );
			}
			$change['theme'] = $theme;
		}
		if ( ! $change ) {
			return SWC_Util::error( 'invalid', 'Nothing to change.', 400 );
		}
		$wpdb->update( SWC_Util::table( 'comments' ), $change, array( 'id' => $id ) );
		SWC_Util::audit( 'comment_moderated', $row['slug'], (string) $id, $change );
		return array( 'ok' => true );
	}

	public static function export( WP_REST_Request $request ) {
		$row = SWC_Consultations::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$type = $request['type'];
		$rows = array();
		if ( 'responses' === $type ) {
			$questions = self::questions( $row );
			$header    = array( 'Response ID', 'Date', 'Source', 'Postcode district', 'Age band', 'Connection to the area' );
			foreach ( $questions as $q ) {
				$header[] = $q['question'];
			}
			$rows[] = $header;
			foreach ( self::rows( 'responses', $row, $request ) as $r ) {
				$answers = json_decode( $r['answers'], true );
				$line    = array(
					(int) $r['id'],
					$r['created_at'],
					$r['source'],
					$r['postcode'],
					isset( self::AGE_BANDS[ $r['age_band'] ] ) ? self::AGE_BANDS[ $r['age_band'] ] : '',
					isset( self::CONNECTIONS[ $r['connection'] ] ) ? self::CONNECTIONS[ $r['connection'] ] : '',
				);
				foreach ( array_keys( $questions ) as $key ) {
					$line[] = is_array( $answers ) && isset( $answers[ $key ] ) && is_string( $answers[ $key ] ) ? $answers[ $key ] : '';
				}
				$rows[] = $line;
			}
		} elseif ( 'comments' === $type ) {
			$rows[] = array( 'Comment ID', 'Date', 'Status', 'Topic', 'Theme', 'Positive or concern', 'Placed on', 'Latitude or % from top of plan', 'Longitude or % from left of plan', 'Comment' );
			foreach ( self::rows( 'comments', $row, $request ) as $c ) {
				$j      = self::comment_json( $c );
				$rows[] = array( $j['id'], $j['date'], ucfirst( $j['status'] ), ucfirst( $j['topic'] ), $j['themeLabel'], 'pos' === $j['sentiment'] ? 'Positive' : ( 'neg' === $j['sentiment'] ? 'Concern' : '' ), 'plan' === $j['place'] ? 'Masterplan' : 'Map', $j['lat'], $j['lng'], $j['body'] );
			}
		} else {
			$rows[] = array( 'Proposal', 'Like', 'Not sure', 'Dislike', 'Total' );
			$data   = self::dashboard( $request );
			foreach ( $data['reactions'] as $r ) {
				$rows[] = array( $r['label'], $r['like'], $r['unsure'], $r['dislike'], $r['like'] + $r['unsure'] + $r['dislike'] );
			}
		}
		return array( 'filename' => $row['slug'] . '-' . $type . '.csv', 'rows' => $rows );
	}
}
