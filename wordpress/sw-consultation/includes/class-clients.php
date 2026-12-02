<?php
/**
 * Clients and invoices for the Smiling Wolf admin (network admins only).
 * Contract: docs/admin-api.md in the app.
 *
 * Decision 6: each client has one WordPress site. Their consultations, team
 * members and uploads live in it. It is created with the client.
 */

defined( 'ABSPATH' ) || exit;

class SWC_Clients {

	public static function routes() {
		$admin = array( 'SWC_Util', 'network_admin' );
		register_rest_route(
			SWC_NS,
			'/admin/clients',
			array(
				array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'list_clients' ), 'permission_callback' => $admin ),
				array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'create_client' ), 'permission_callback' => $admin ),
			)
		);
		register_rest_route( SWC_NS, '/admin/clients/(?P<id>client-\d+)', array( 'methods' => 'PATCH', 'callback' => array( __CLASS__, 'update_client' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/admin/invoices', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'list_invoices' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/admin/clients/(?P<id>client-\d+)/invoices', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'create_invoice' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/admin/invoices/(?P<id>inv-\d+)', array( 'methods' => 'PATCH', 'callback' => array( __CLASS__, 'update_invoice' ), 'permission_callback' => $admin ) );
	}

	/* ---------- Reading ---------- */

	public static function numeric_id( $id, $prefix ) {
		return preg_match( '/^' . $prefix . '-(\d+)$/', (string) $id, $m ) ? (int) $m[1] : 0;
	}

	/** A client row by numeric id, or null. */
	public static function row( $id ) {
		global $wpdb;
		if ( ! $id ) {
			return null;
		}
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'clients' ) . ' WHERE id = %d', $id ), ARRAY_A );
		return $row ? $row : null;
	}

	public static function by_stripe_customer( $customer ) {
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'clients' ) . ' WHERE stripe_customer_id = %s', $customer ), ARRAY_A );
		return $row ? $row : null;
	}

	public static function to_json( $row, $sites = null ) {
		if ( null === $sites ) {
			$sites = SWC_Consultations::slugs_for_client( (int) $row['id'] );
		}
		return array(
			'id'                   => 'client-' . $row['id'],
			'name'                 => $row['name'],
			'kind'                 => $row['kind'],
			'contactName'          => $row['contact_name'],
			'contactEmail'         => $row['contact_email'],
			'plan'                 => $row['plan'],
			'status'               => $row['status'],
			'siteQuota'            => (int) $row['site_quota'],
			'sites'                => $sites,
			'monthlyValue'         => null === $row['monthly_value'] ? null : (int) $row['monthly_value'],
			'createdAt'            => $row['created_at'],
			'trialEndsAt'          => $row['trial_ends_at'] ? $row['trial_ends_at'] : null,
			'paidUntil'            => $row['paid_until'] ? $row['paid_until'] : null,
			'graceFrom'            => $row['grace_from'] ? $row['grace_from'] : null,
			'notes'                => (string) $row['notes'],
			'stripeCustomerId'     => $row['stripe_customer_id'] ? $row['stripe_customer_id'] : null,
			'stripeSubscriptionId' => $row['stripe_subscription_id'] ? $row['stripe_subscription_id'] : null,
		);
	}

	public static function list_clients() {
		global $wpdb;
		$rows  = $wpdb->get_results( 'SELECT * FROM ' . SWC_Util::table( 'clients' ) . ' ORDER BY id DESC', ARRAY_A );
		$sites = SWC_Consultations::slugs_by_client();
		$out   = array();
		foreach ( $rows as $row ) {
			$out[] = self::to_json( $row, isset( $sites[ (int) $row['id'] ] ) ? $sites[ (int) $row['id'] ] : array() );
		}
		return $out;
	}

	/* ---------- Checking input (the same rules as the app's lib/validation.ts) ---------- */

	/**
	 * Turns app fields into table columns, checking each one.
	 *
	 * @return array|WP_Error Columns to write.
	 */
	private static function columns( array $body, $creating ) {
		$cols = array();
		$fail = static function ( $message ) {
			return SWC_Util::error( 'invalid', $message, 400 );
		};

		if ( $creating || array_key_exists( 'name', $body ) ) {
			$name = SWC_Util::line( isset( $body['name'] ) ? $body['name'] : '', 120 );
			if ( mb_strlen( $name ) < 2 ) {
				return $fail( "Enter the client's name." );
			}
			$cols['name'] = $name;
		}
		if ( $creating || array_key_exists( 'kind', $body ) ) {
			$kind = isset( $body['kind'] ) ? $body['kind'] : '';
			if ( ! in_array( $kind, SWC_Rules::KINDS, true ) ) {
				return $fail( 'Choose the type of client.' );
			}
			$cols['kind'] = $kind;
		}
		if ( array_key_exists( 'contactName', $body ) ) {
			$cols['contact_name'] = SWC_Util::line( $body['contactName'], 120 );
		}
		if ( $creating || array_key_exists( 'contactEmail', $body ) ) {
			$email = strtolower( trim( (string) ( isset( $body['contactEmail'] ) ? $body['contactEmail'] : '' ) ) );
			if ( ! SWC_Util::is_email( $email ) ) {
				return $fail( "Enter the contact's email address." );
			}
			$cols['contact_email'] = $email;
		}
		if ( $creating || array_key_exists( 'plan', $body ) ) {
			$plan = isset( $body['plan'] ) ? $body['plan'] : '';
			if ( ! in_array( $plan, SWC_Rules::PLANS, true ) ) {
				return $fail( 'Choose a plan.' );
			}
			$cols['plan'] = $plan;
		}
		if ( $creating || array_key_exists( 'status', $body ) ) {
			$status = isset( $body['status'] ) ? $body['status'] : ( isset( $cols['plan'] ) && 'trial' === $cols['plan'] ? 'trial' : 'active' );
			if ( ! in_array( $status, SWC_Rules::STATUSES, true ) ) {
				return $fail( 'Choose a status.' );
			}
			$cols['status'] = $status;
		}
		if ( $creating || array_key_exists( 'siteQuota', $body ) ) {
			$quota = isset( $body['siteQuota'] ) ? $body['siteQuota'] : 1;
			if ( ! is_numeric( $quota ) || (int) $quota != $quota || $quota < 0 || $quota > 200 ) { // phpcs:ignore Universal.Operators.StrictComparisons
				return $fail( 'The site limit must be a whole number from 0 to 200.' );
			}
			$cols['site_quota'] = (int) $quota;
		}
		if ( array_key_exists( 'monthlyValue', $body ) ) {
			$value = $body['monthlyValue'];
			if ( null !== $value && ( ! is_int( $value ) || $value < 0 || $value > 100000000 ) ) {
				return $fail( 'The monthly value must be whole pence.' );
			}
			$cols['monthly_value'] = $value;
		}
		foreach ( array( 'trialEndsAt' => 'trial_ends_at', 'paidUntil' => 'paid_until', 'graceFrom' => 'grace_from' ) as $key => $col ) {
			if ( array_key_exists( $key, $body ) ) {
				if ( null !== $body[ $key ] && ! SWC_Util::is_day( $body[ $key ] ) ) {
					return $fail( 'Dates must be real days, written YYYY-MM-DD.' );
				}
				$cols[ $col ] = $body[ $key ];
			}
		}
		if ( array_key_exists( 'notes', $body ) ) {
			$cols['notes'] = SWC_Util::text( $body['notes'], 2000 );
		}
		foreach ( array( 'stripeCustomerId' => 'stripe_customer_id', 'stripeSubscriptionId' => 'stripe_subscription_id' ) as $key => $col ) {
			if ( array_key_exists( $key, $body ) ) {
				if ( null !== $body[ $key ] && ! preg_match( '/^[A-Za-z0-9_]{3,64}$/', (string) $body[ $key ] ) ) {
					return $fail( 'That Stripe id does not look right.' );
				}
				$cols[ $col ] = $body[ $key ];
			}
		}
		return $cols;
	}

	/* ---------- Writing ---------- */

	/** The client's own WordPress site, created on first need. */
	public static function ensure_blog( array $client ) {
		global $wpdb;
		if ( ! empty( $client['blog_id'] ) && get_site( (int) $client['blog_id'] ) ) {
			return (int) $client['blog_id'];
		}
		$blog = SWC_Consultations::create_blog( 'client-' . $client['id'], $client['name'] );
		if ( is_wp_error( $blog ) ) {
			return $blog;
		}
		$wpdb->update( SWC_Util::table( 'clients' ), array( 'blog_id' => $blog ), array( 'id' => (int) $client['id'] ) );
		return $blog;
	}

	public static function create_client( WP_REST_Request $request ) {
		global $wpdb;
		$body = (array) $request->get_json_params();
		$cols = self::columns( $body, true );
		if ( is_wp_error( $cols ) ) {
			return $cols;
		}
		$cols['created_at'] = SWC_Util::today();
		if ( ! array_key_exists( 'trial_ends_at', $cols ) ) {
			$cols['trial_ends_at'] = 'trial' === $cols['plan'] ? SWC_Util::add_days( $cols['created_at'], SWC_Rules::TRIAL_DAYS ) : null;
		}
		if ( ! isset( $cols['notes'] ) ) {
			$cols['notes'] = '';
		}
		if ( false === $wpdb->insert( SWC_Util::table( 'clients' ), $cols ) ) {
			return SWC_Util::error( 'save_failed', 'Could not save the client.', 500 );
		}
		$client = self::row( (int) $wpdb->insert_id );
		$blog   = self::ensure_blog( $client );
		if ( is_wp_error( $blog ) ) {
			return $blog;
		}
		SWC_Util::audit( 'client_created', '', 'client-' . $client['id'], array( 'plan' => $client['plan'] ) );
		return new WP_REST_Response( self::to_json( self::row( (int) $client['id'] ) ), 201 );
	}

	public static function update_client( WP_REST_Request $request ) {
		global $wpdb;
		$id     = self::numeric_id( $request['id'], 'client' );
		$client = self::row( $id );
		if ( ! $client ) {
			return SWC_Util::error( 'no_client', 'That client no longer exists.', 404 );
		}
		$body = (array) $request->get_json_params();
		$cols = self::columns( $body, false );
		if ( is_wp_error( $cols ) ) {
			return $cols;
		}
		/* Decision 5: the grace period starts the first day payment stops, and ends when they pay. */
		if ( isset( $cols['status'] ) && $cols['status'] !== $client['status'] && ! array_key_exists( 'grace_from', $cols ) ) {
			$cols['grace_from'] = in_array( $cols['status'], array( 'past_due', 'paused' ), true )
				? ( $client['grace_from'] ? $client['grace_from'] : SWC_Util::today() )
				: null;
		}
		if ( $cols ) {
			$wpdb->update( SWC_Util::table( 'clients' ), $cols, array( 'id' => $id ) );
		}
		/* Linking consultations to this client moves them into the client's site. */
		if ( isset( $body['sites'] ) && is_array( $body['sites'] ) ) {
			$linked = SWC_Consultations::assign_to_client( self::row( $id ), $body['sites'] );
			if ( is_wp_error( $linked ) ) {
				return $linked;
			}
		}
		SWC_Util::audit( 'client_updated', '', 'client-' . $id, array_keys( $body ) );
		return self::to_json( self::row( $id ) );
	}

	/* ---------- Invoices ---------- */

	public static function invoice_json( $row ) {
		return array(
			'id'          => 'inv-' . $row['id'],
			'clientId'    => 'client-' . $row['client_id'],
			'number'      => $row['number'],
			'description' => $row['description'],
			'amount'      => (int) $row['amount'],
			'status'      => $row['status'],
			'issuedAt'    => $row['issued_at'],
			'dueAt'       => $row['due_at'],
			'paidAt'      => $row['paid_at'] ? $row['paid_at'] : null,
			'reference'   => $row['reference'] ? $row['reference'] : null,
		);
	}

	public static function list_invoices() {
		global $wpdb;
		$rows = $wpdb->get_results( 'SELECT * FROM ' . SWC_Util::table( 'invoices' ) . ' ORDER BY issued_at DESC, id DESC', ARRAY_A );
		return array_map( array( __CLASS__, 'invoice_json' ), $rows );
	}

	public static function create_invoice( WP_REST_Request $request ) {
		global $wpdb;
		$client = self::row( self::numeric_id( $request['id'], 'client' ) );
		if ( ! $client ) {
			return SWC_Util::error( 'no_client', 'That client no longer exists.', 404 );
		}
		$body        = (array) $request->get_json_params();
		$description = SWC_Util::line( isset( $body['description'] ) ? $body['description'] : '', 200 );
		$amount      = isset( $body['amount'] ) ? $body['amount'] : null;
		$status      = isset( $body['status'] ) ? $body['status'] : 'draft';
		$issued      = isset( $body['issuedAt'] ) ? $body['issuedAt'] : SWC_Util::today();
		$due         = isset( $body['dueAt'] ) ? $body['dueAt'] : $issued;
		$paid        = isset( $body['paidAt'] ) ? $body['paidAt'] : null;
		$reference   = isset( $body['reference'] ) && '' !== $body['reference'] ? (string) $body['reference'] : null;

		if ( mb_strlen( $description ) < 2 ) {
			return SWC_Util::error( 'invalid', 'Say what the invoice is for.', 400 );
		}
		if ( ! is_int( $amount ) || $amount <= 0 || $amount > 100000000 ) {
			return SWC_Util::error( 'invalid', 'The amount must be whole pence, more than 0.', 400 );
		}
		if ( ! in_array( $status, array( 'draft', 'sent', 'paid' ), true ) ) {
			return SWC_Util::error( 'invalid', 'New invoices are drafts, sent, or paid (card payments).', 400 );
		}
		if ( ! SWC_Util::is_day( $issued ) || ! SWC_Util::is_day( $due ) || ( null !== $paid && ! SWC_Util::is_day( $paid ) ) ) {
			return SWC_Util::error( 'invalid', 'Dates must be real days, written YYYY-MM-DD.', 400 );
		}
		if ( null !== $reference && ! preg_match( '/^[A-Za-z0-9_-]{3,100}$/', $reference ) ) {
			return SWC_Util::error( 'invalid', 'That payment reference does not look right.', 400 );
		}

		/* A payment message delivered twice records the payment once. */
		if ( $reference ) {
			$existing = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'invoices' ) . ' WHERE reference = %s', $reference ), ARRAY_A );
			if ( $existing ) {
				return self::invoice_json( $existing );
			}
		}

		/* Numbers count up per year. The unique index makes a clash fail, so try the next number. */
		$year = substr( $issued, 0, 4 );
		for ( $attempt = 0; $attempt < 8; $attempt++ ) {
			$last   = $wpdb->get_var( $wpdb->prepare( 'SELECT number FROM ' . SWC_Util::table( 'invoices' ) . ' WHERE number LIKE %s ORDER BY number DESC LIMIT 1', 'SW-' . $year . '-%' ) );
			$next   = $last ? (int) substr( $last, -4 ) + 1 + $attempt : 1 + $attempt;
			$number = sprintf( 'SW-%s-%04d', $year, $next );
			$ok     = $wpdb->insert(
				SWC_Util::table( 'invoices' ),
				array(
					'client_id'   => (int) $client['id'],
					'number'      => $number,
					'description' => $description,
					'amount'      => $amount,
					'status'      => $status,
					'issued_at'   => $issued,
					'due_at'      => $due,
					'paid_at'     => 'paid' === $status ? ( $paid ? $paid : SWC_Util::today() ) : null,
					'reference'   => $reference,
				)
			);
			if ( $ok ) {
				$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'invoices' ) . ' WHERE id = %d', $wpdb->insert_id ), ARRAY_A );
				SWC_Util::audit( 'invoice_created', '', $number, array( 'client' => 'client-' . $client['id'], 'amount' => $amount, 'status' => $status ) );
				return new WP_REST_Response( self::invoice_json( $row ), 201 );
			}
			if ( $reference ) {
				$existing = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'invoices' ) . ' WHERE reference = %s', $reference ), ARRAY_A );
				if ( $existing ) {
					return self::invoice_json( $existing );
				}
			}
		}
		return SWC_Util::error( 'save_failed', 'Could not number the invoice. Try again.', 500 );
	}

	public static function update_invoice( WP_REST_Request $request ) {
		global $wpdb;
		$id  = self::numeric_id( $request['id'], 'inv' );
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'invoices' ) . ' WHERE id = %d', $id ), ARRAY_A );
		if ( ! $row ) {
			return SWC_Util::error( 'no_invoice', 'That invoice no longer exists.', 404 );
		}
		$status = SWC_Util::param( $request, 'status' );
		if ( ! in_array( $status, array( 'draft', 'sent', 'paid', 'void' ), true ) ) {
			return SWC_Util::error( 'invalid', 'Unknown invoice status.', 400 );
		}
		$paid = SWC_Util::param( $request, 'paidAt' );
		if ( 'paid' === $status ) {
			$paid = SWC_Util::is_day( $paid ) ? $paid : SWC_Util::today();
		} else {
			$paid = null;
		}
		$wpdb->update( SWC_Util::table( 'invoices' ), array( 'status' => $status, 'paid_at' => $paid ), array( 'id' => $id ) );
		SWC_Util::audit( 'invoice_' . $status, '', $row['number'] );
		return self::invoice_json( $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'invoices' ) . ' WHERE id = %d', $id ), ARRAY_A ) );
	}
}
