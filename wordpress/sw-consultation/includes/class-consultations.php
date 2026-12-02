<?php
/**
 * Consultations: each is one consultation website, built in the app's editor.
 * Its page (draft and published) is stored here; it lives in its client's
 * WordPress site (or a site of its own when it has no client), which holds
 * the people who can open it and its uploads.
 */

defined( 'ABSPATH' ) || exit;

class SWC_Consultations {

	const MAX_PAGE_BYTES = 2000000;
	const MEDIA_TYPES    = array(
		'image/jpeg'      => 8000000,
		'image/png'       => 8000000,
		'image/webp'      => 8000000,
		'image/gif'       => 8000000,
		'application/pdf' => 20000000,
	);

	public static function routes() {
		$admin = array( 'SWC_Util', 'network_admin' );
		$slug  = '(?P<slug>[a-z0-9-]{1,40})';

		register_rest_route(
			SWC_NS,
			'/network/sites',
			array(
				array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'list_sites' ), 'permission_callback' => $admin ),
				array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'create_site' ), 'permission_callback' => $admin ),
			)
		);
		register_rest_route( SWC_NS, '/network/domains', array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'list_domains' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/network/sites/' . $slug . '/domain', array( 'methods' => 'PUT', 'callback' => array( __CLASS__, 'set_domain' ), 'permission_callback' => $admin ) );

		register_rest_route(
			SWC_NS,
			'/consultations/' . $slug . '/page',
			array(
				array( 'methods' => 'GET', 'callback' => array( __CLASS__, 'get_page' ), 'permission_callback' => $admin ),
				array( 'methods' => 'PUT', 'callback' => array( __CLASS__, 'save_page' ), 'permission_callback' => $admin ),
			)
		);
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/page/publish', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'publish' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/page/unpublish', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'unpublish' ), 'permission_callback' => $admin ) );
		register_rest_route( SWC_NS, '/consultations/' . $slug . '/media', array( 'methods' => 'POST', 'callback' => array( __CLASS__, 'upload' ), 'permission_callback' => $admin ) );
	}

	/* ---------- Lookups ---------- */

	public static function find( $slug ) {
		global $wpdb;
		if ( ! is_string( $slug ) || ! preg_match( '/^[a-z0-9-]{1,40}$/', $slug ) ) {
			return null;
		}
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . SWC_Util::table( 'consultations' ) . ' WHERE slug = %s', $slug ), ARRAY_A );
		return $row ? $row : null;
	}

	/** The consultation for a route, or a "not found" error. */
	public static function from_request( WP_REST_Request $request ) {
		$row = self::find( $request['slug'] );
		return $row ? $row : SWC_Util::error( 'no_site', 'No such consultation.', 404 );
	}

	public static function client_of( array $consultation ) {
		return $consultation['client_id'] ? SWC_Clients::row( (int) $consultation['client_id'] ) : null;
	}

	public static function slugs_for_client( $client_id ) {
		global $wpdb;
		return $wpdb->get_col( $wpdb->prepare( 'SELECT slug FROM ' . SWC_Util::table( 'consultations' ) . ' WHERE client_id = %d ORDER BY id', $client_id ) );
	}

	/** client id => slugs, for listing every client at once. */
	public static function slugs_by_client() {
		global $wpdb;
		$out = array();
		foreach ( $wpdb->get_results( 'SELECT client_id, slug FROM ' . SWC_Util::table( 'consultations' ) . ' WHERE client_id IS NOT NULL ORDER BY id', ARRAY_A ) as $row ) {
			$out[ (int) $row['client_id'] ][] = $row['slug'];
		}
		return $out;
	}

	/** Consultations this person may open: every one in the WordPress sites they belong to. */
	public static function slugs_for_user( $user_id ) {
		global $wpdb;
		$blogs = array_map( 'intval', array_keys( get_blogs_of_user( $user_id ) ) );
		$blogs = array_values( array_diff( $blogs, array( SWC_Util::main_site() ) ) );
		if ( ! $blogs ) {
			return array();
		}
		$in = implode( ',', $blogs );
		return $wpdb->get_col( 'SELECT slug FROM ' . SWC_Util::table( 'consultations' ) . " WHERE blog_id IN ($in) ORDER BY id" ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- integers only.
	}

	public static function summary( array $row ) {
		return array(
			'slug'        => $row['slug'],
			'name'        => $row['name'],
			'hasDraft'    => ! empty( $row['draft'] ),
			'published'   => ! empty( $row['published'] ),
			'savedAt'     => SWC_Util::iso( $row['saved_at'] ),
			'publishedAt' => SWC_Util::iso( $row['published_at'] ),
			'createdAt'   => SWC_Util::iso( $row['created_at'] ),
			'client'      => $row['client_id'] ? 'client-' . $row['client_id'] : null,
		);
	}

	private static function page_json( array $row ) {
		return array(
			'name'        => $row['name'],
			'draft'       => $row['draft'] ? json_decode( $row['draft'], true ) : null,
			'published'   => $row['published'] ? json_decode( $row['published'], true ) : null,
			'savedAt'     => SWC_Util::iso( $row['saved_at'] ),
			'publishedAt' => SWC_Util::iso( $row['published_at'] ),
		);
	}

	/* ---------- WordPress sites ---------- */

	/** Makes a WordPress site in the network (subdirectory or subdomain, whichever the network uses). */
	public static function create_blog( $label, $title ) {
		$network = get_network();
		$label   = sanitize_title( $label );
		if ( is_subdomain_install() ) {
			$domain = $label . '.' . preg_replace( '/^www\./', '', $network->domain );
			$path   = $network->path;
		} else {
			$domain = $network->domain;
			$path   = trailingslashit( $network->path . $label );
		}
		$existing = get_blog_id_from_url( $domain, $path );
		if ( $existing ) {
			return (int) $existing;
		}
		$blog = wpmu_create_blog( $domain, $path, $title, get_current_user_id() ? get_current_user_id() : 1, array( 'public' => 0 ), $network->id );
		if ( is_wp_error( $blog ) ) {
			return SWC_Util::error( 'site_failed', 'Could not create the WordPress site: ' . $blog->get_error_message(), 500 );
		}
		return (int) $blog;
	}

	/* ---------- Routes ---------- */

	public static function list_sites() {
		global $wpdb;
		$rows = $wpdb->get_results( 'SELECT * FROM ' . SWC_Util::table( 'consultations' ) . ' ORDER BY created_at DESC, id DESC', ARRAY_A );
		return array_map( array( __CLASS__, 'summary' ), $rows );
	}

	public static function create_site( WP_REST_Request $request ) {
		global $wpdb;
		$name    = SWC_Util::line( SWC_Util::param( $request, 'name', '' ), 80 );
		$slug    = (string) SWC_Util::param( $request, 'slug', '' );
		$owner   = (int) SWC_Util::param( $request, 'owner', 0 );
		$client  = SWC_Util::param( $request, 'client' );
		$problem = SWC_Util::slug_problem( $slug );

		if ( mb_strlen( $name ) < 2 ) {
			return SWC_Util::error( 'invalid', 'Give the site a name of 2 to 80 characters.', 400 );
		}
		if ( $problem ) {
			return SWC_Util::error( 'bad_slug', $problem, 400 );
		}
		if ( self::find( $slug ) ) {
			return SWC_Util::error( 'slug_taken', 'That web address is taken. Try another.', 409 );
		}

		$client_row = null;
		if ( $client ) {
			$client_row = SWC_Clients::row( SWC_Clients::numeric_id( $client, 'client' ) );
			if ( ! $client_row ) {
				return SWC_Util::error( 'no_client', 'That client no longer exists.', 404 );
			}
			$limit = SWC_Rules::site_limit_problem( $client_row, count( self::slugs_for_client( (int) $client_row['id'] ) ) );
			if ( $limit ) {
				return $limit;
			}
			$blog = SWC_Clients::ensure_blog( $client_row );
		} else {
			/* No client yet: the consultation gets a WordPress site of its own. */
			$blog = self::create_blog( 'site-' . $slug, $name );
		}
		if ( is_wp_error( $blog ) ) {
			return $blog;
		}

		$ok = $wpdb->insert(
			SWC_Util::table( 'consultations' ),
			array(
				'slug'       => $slug,
				'name'       => $name,
				'client_id'  => $client_row ? (int) $client_row['id'] : null,
				'blog_id'    => $blog,
				'owner_id'   => $owner,
				'created_at' => SWC_Util::now(),
			)
		);
		if ( ! $ok ) {
			return SWC_Util::error( 'slug_taken', 'That web address is taken. Try another.', 409 );
		}
		SWC_Util::audit( 'site_created', $slug, $name, array( 'client' => $client ) );
		return new WP_REST_Response( self::summary( self::find( $slug ) ), 201 );
	}

	/** Moves consultations into a client (and its WordPress site). Respects the client's site limit. */
	public static function assign_to_client( array $client, array $slugs ) {
		global $wpdb;
		$current = self::slugs_for_client( (int) $client['id'] );
		$adding  = array_values( array_diff( array_unique( array_filter( $slugs, 'is_string' ) ), $current ) );
		if ( ! $adding ) {
			return true;
		}
		$limit = SWC_Rules::site_limit_problem( $client, count( $current ) + count( $adding ) - 1 );
		if ( $limit ) {
			return $limit;
		}
		$blog = SWC_Clients::ensure_blog( $client );
		if ( is_wp_error( $blog ) ) {
			return $blog;
		}
		foreach ( $adding as $slug ) {
			if ( self::find( $slug ) ) {
				$wpdb->update( SWC_Util::table( 'consultations' ), array( 'client_id' => (int) $client['id'], 'blog_id' => $blog ), array( 'slug' => $slug ) );
			}
		}
		return true;
	}

	public static function get_page( WP_REST_Request $request ) {
		$row = self::from_request( $request );
		return is_wp_error( $row ) ? $row : self::page_json( $row );
	}

	/** Checks the shape the app's editor sends: blocks with id, kind and props. */
	private static function clean_page( $page ) {
		if ( ! is_array( $page ) || ! isset( $page['blocks'] ) || ! is_array( $page['blocks'] ) || count( $page['blocks'] ) > 200 ) {
			return SWC_Util::error( 'bad_page', 'That page could not be read.', 400 );
		}
		$blocks = array();
		foreach ( $page['blocks'] as $block ) {
			if ( ! is_array( $block ) || empty( $block['id'] ) || empty( $block['kind'] ) || ! is_string( $block['kind'] ) || ! preg_match( '/^[a-z]{2,20}$/', $block['kind'] ) ) {
				return SWC_Util::error( 'bad_page', 'That page could not be read.', 400 );
			}
			$blocks[] = array(
				'id'    => substr( (string) $block['id'], 0, 64 ),
				'kind'  => $block['kind'],
				'props' => isset( $block['props'] ) && is_array( $block['props'] ) ? $block['props'] : array(),
			);
		}
		$accent = isset( $page['accent'] ) && is_string( $page['accent'] ) && preg_match( '/^#[0-9a-fA-F]{6}$/', $page['accent'] ) ? $page['accent'] : null;
		$theme  = isset( $page['theme'] ) && is_string( $page['theme'] ) && preg_match( '/^[a-z0-9-]{1,40}$/', $page['theme'] ) ? $page['theme'] : null;
		$json   = wp_json_encode( array( 'blocks' => $blocks, 'accent' => $accent, 'theme' => $theme ) );
		if ( strlen( $json ) > self::MAX_PAGE_BYTES ) {
			return SWC_Util::error( 'page_too_big', 'This page is too large to save. Remove some content or use links for big files.', 413 );
		}
		return $json;
	}

	public static function save_page( WP_REST_Request $request ) {
		global $wpdb;
		$row = self::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$json = self::clean_page( SWC_Util::param( $request, 'page' ) );
		if ( is_wp_error( $json ) ) {
			return $json;
		}
		$now = SWC_Util::now();
		$wpdb->update( SWC_Util::table( 'consultations' ), array( 'draft' => $json, 'saved_at' => $now ), array( 'id' => (int) $row['id'] ) );
		return array( 'ok' => true, 'savedAt' => SWC_Util::iso( $now ) );
	}

	public static function publish( WP_REST_Request $request ) {
		global $wpdb;
		$row = self::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		if ( empty( $row['draft'] ) ) {
			return SWC_Util::error( 'nothing_to_publish', 'Save the page before publishing it.', 409 );
		}
		$problem = SWC_Rules::publish_problem( self::client_of( $row ) );
		if ( $problem ) {
			return $problem;
		}
		$wpdb->update( SWC_Util::table( 'consultations' ), array( 'published' => $row['draft'], 'published_at' => SWC_Util::now() ), array( 'id' => (int) $row['id'] ) );
		SWC_Util::audit( 'page_published', $row['slug'] );
		return self::page_json( self::find( $row['slug'] ) );
	}

	public static function unpublish( WP_REST_Request $request ) {
		global $wpdb;
		$row = self::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$wpdb->update( SWC_Util::table( 'consultations' ), array( 'published' => null, 'published_at' => null ), array( 'id' => (int) $row['id'] ) );
		SWC_Util::audit( 'page_unpublished', $row['slug'] );
		return self::page_json( self::find( $row['slug'] ) );
	}

	/* ---------- Clients' own domains ---------- */

	private static function domain_json( array $row ) {
		return array(
			'site'      => $row['slug'],
			'domain'    => $row['domain'],
			'connected' => (bool) $row['domain_connected'],
			'checkedAt' => SWC_Util::iso( $row['domain_checked_at'] ),
		);
	}

	public static function list_domains() {
		global $wpdb;
		$rows = $wpdb->get_results( 'SELECT slug, domain, domain_connected, domain_checked_at FROM ' . SWC_Util::table( 'consultations' ) . ' WHERE domain IS NOT NULL ORDER BY slug', ARRAY_A );
		return array_map( array( __CLASS__, 'domain_json' ), $rows );
	}

	public static function set_domain( WP_REST_Request $request ) {
		global $wpdb;
		$row = self::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$domain = SWC_Util::param( $request, 'domain' );
		if ( null === $domain || '' === $domain ) {
			$wpdb->update( SWC_Util::table( 'consultations' ), array( 'domain' => null, 'domain_connected' => 0, 'domain_checked_at' => null ), array( 'id' => (int) $row['id'] ) );
			SWC_Util::audit( 'domain_removed', $row['slug'], (string) $row['domain'] );
			return null;
		}
		$domain = strtolower( trim( (string) $domain ) );
		if ( ! preg_match( '/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $domain ) ) {
			return SWC_Util::error( 'bad_domain', 'That is not a domain name.', 400 );
		}
		$taken = $wpdb->get_var( $wpdb->prepare( 'SELECT slug FROM ' . SWC_Util::table( 'consultations' ) . ' WHERE domain = %s AND id <> %d', $domain, (int) $row['id'] ) );
		if ( $taken ) {
			return SWC_Util::error( 'domain_taken', 'Another consultation already uses that domain.', 409 );
		}
		$checked = SWC_Util::param( $request, 'checkedAt' );
		$wpdb->update(
			SWC_Util::table( 'consultations' ),
			array(
				'domain'            => $domain,
				'domain_connected'  => SWC_Util::param( $request, 'connected' ) ? 1 : 0,
				'domain_checked_at' => $checked ? gmdate( 'Y-m-d H:i:s', strtotime( (string) $checked ) ) : null,
			),
			array( 'id' => (int) $row['id'] )
		);
		if ( $domain !== $row['domain'] ) {
			SWC_Util::audit( 'domain_set', $row['slug'], $domain );
		}
		return self::domain_json( self::find( $row['slug'] ) );
	}

	/* ---------- Uploads ---------- */

	/** Puts a file in the media library of the consultation's WordPress site. The body is the file itself. */
	public static function upload( WP_REST_Request $request ) {
		$row = self::from_request( $request );
		if ( is_wp_error( $row ) ) {
			return $row;
		}
		$bytes = $request->get_body();
		$type  = strtolower( trim( explode( ';', (string) $request->get_header( 'content-type' ) )[0] ) );
		if ( ! isset( self::MEDIA_TYPES[ $type ] ) ) {
			return SWC_Util::error( 'bad_type', 'Upload a JPG, PNG, WebP or GIF image, or a PDF.', 415 );
		}
		if ( '' === $bytes || strlen( $bytes ) > self::MEDIA_TYPES[ $type ] ) {
			return SWC_Util::error( 'too_big', 'That file is empty or too large.', 413 );
		}
		/* The bytes must really be what the type says. */
		$sniffed = function_exists( 'finfo_open' ) ? finfo_buffer( finfo_open( FILEINFO_MIME_TYPE ), $bytes ) : $type;
		if ( $sniffed !== $type ) {
			return SWC_Util::error( 'bad_type', 'That file is not the type it says it is.', 415 );
		}
		$name = sanitize_file_name( (string) $request->get_param( 'filename' ) );
		$ext  = array( 'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif', 'application/pdf' => 'pdf' )[ $type ];
		$name = ( $name ? preg_replace( '/\.[A-Za-z0-9]+$/', '', $name ) : 'upload' ) . '.' . $ext;

		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';

		$tmp = wp_tempnam( $name );
		file_put_contents( $tmp, $bytes ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents

		switch_to_blog( (int) $row['blog_id'] );
		$id = media_handle_sideload( array( 'name' => $name, 'tmp_name' => $tmp ), 0 );
		$url = is_wp_error( $id ) ? null : wp_get_attachment_url( $id );
		restore_current_blog();
		if ( file_exists( $tmp ) ) {
			wp_delete_file( $tmp );
		}
		if ( is_wp_error( $id ) ) {
			return SWC_Util::error( 'upload_failed', 'WordPress could not store the file: ' . $id->get_error_message(), 500 );
		}
		SWC_Util::audit( 'upload', $row['slug'], $name, array( 'type' => $type, 'size' => strlen( $bytes ) ) );
		return new WP_REST_Response( array( 'id' => (int) $id, 'url' => $url, 'size' => strlen( $bytes ), 'type' => $type ), 201 );
	}
}
