<?php
/**
 * Network-wide tables, created and upgraded with dbDelta. The schema version
 * is a network option, so an updated plugin upgrades itself on the next load.
 */

defined( 'ABSPATH' ) || exit;

class SWC_Schema {

	const VERSION = 1;
	const OPTION  = 'swc_schema_version';

	public static function maybe_upgrade() {
		if ( (int) get_site_option( self::OPTION, 0 ) < self::VERSION ) {
			self::install();
		}
	}

	public static function install() {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		$charset = $wpdb->get_charset_collate();
		$t       = array( 'SWC_Util', 'table' );

		$sql = array();

		$sql[] = 'CREATE TABLE ' . call_user_func( $t, 'clients' ) . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  name varchar(120) NOT NULL,
  kind varchar(20) NOT NULL DEFAULT 'other',
  contact_name varchar(120) NOT NULL DEFAULT '',
  contact_email varchar(254) NOT NULL DEFAULT '',
  plan varchar(20) NOT NULL DEFAULT 'trial',
  status varchar(20) NOT NULL DEFAULT 'trial',
  site_quota int(11) NOT NULL DEFAULT 1,
  monthly_value bigint(20) DEFAULT NULL,
  created_at date NOT NULL,
  trial_ends_at date DEFAULT NULL,
  paid_until date DEFAULT NULL,
  grace_from date DEFAULT NULL,
  notes text,
  stripe_customer_id varchar(64) DEFAULT NULL,
  stripe_subscription_id varchar(64) DEFAULT NULL,
  blog_id bigint(20) unsigned DEFAULT NULL,
  PRIMARY KEY  (id),
  KEY stripe_customer_id (stripe_customer_id)
) $charset;";

		$sql[] = 'CREATE TABLE ' . call_user_func( $t, 'consultations' ) . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  slug varchar(40) NOT NULL,
  name varchar(80) NOT NULL,
  client_id bigint(20) unsigned DEFAULT NULL,
  blog_id bigint(20) unsigned NOT NULL,
  owner_id bigint(20) unsigned NOT NULL DEFAULT 0,
  draft longtext,
  published longtext,
  saved_at datetime DEFAULT NULL,
  published_at datetime DEFAULT NULL,
  created_at datetime NOT NULL,
  domain varchar(253) DEFAULT NULL,
  domain_connected tinyint(1) NOT NULL DEFAULT 0,
  domain_checked_at datetime DEFAULT NULL,
  PRIMARY KEY  (id),
  UNIQUE KEY slug (slug),
  UNIQUE KEY domain (domain),
  KEY client_id (client_id),
  KEY blog_id (blog_id)
) $charset;";

		$sql[] = 'CREATE TABLE ' . call_user_func( $t, 'invoices' ) . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  client_id bigint(20) unsigned NOT NULL,
  number varchar(20) NOT NULL,
  description varchar(200) NOT NULL,
  amount bigint(20) NOT NULL,
  status varchar(10) NOT NULL DEFAULT 'draft',
  issued_at date NOT NULL,
  due_at date NOT NULL,
  paid_at date DEFAULT NULL,
  reference varchar(100) DEFAULT NULL,
  PRIMARY KEY  (id),
  UNIQUE KEY number (number),
  UNIQUE KEY reference (reference),
  KEY client_id (client_id)
) $charset;";

		$sql[] = 'CREATE TABLE ' . call_user_func( $t, 'responses' ) . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  consultation_id bigint(20) unsigned NOT NULL,
  created_at datetime NOT NULL,
  source varchar(20) NOT NULL DEFAULT 'web',
  answers longtext NOT NULL,
  postcode varchar(10) NOT NULL DEFAULT '',
  age_band varchar(40) NOT NULL DEFAULT '',
  connection varchar(60) NOT NULL DEFAULT '',
  visitor char(64) NOT NULL DEFAULT '',
  PRIMARY KEY  (id),
  KEY consultation_id (consultation_id)
) $charset;";

		$sql[] = 'CREATE TABLE ' . call_user_func( $t, 'comments' ) . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  consultation_id bigint(20) unsigned NOT NULL,
  created_at datetime NOT NULL,
  lat double NOT NULL DEFAULT 0,
  lng double NOT NULL DEFAULT 0,
  place varchar(4) NOT NULL DEFAULT 'map',
  topic varchar(40) NOT NULL DEFAULT '',
  theme varchar(40) NOT NULL DEFAULT '',
  sentiment varchar(3) NOT NULL DEFAULT '',
  body text NOT NULL,
  status varchar(10) NOT NULL DEFAULT 'pending',
  visitor char(64) NOT NULL DEFAULT '',
  PRIMARY KEY  (id),
  KEY consultation_id (consultation_id)
) $charset;";

		$sql[] = 'CREATE TABLE ' . call_user_func( $t, 'reactions' ) . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  consultation_id bigint(20) unsigned NOT NULL,
  item varchar(60) NOT NULL,
  value varchar(8) NOT NULL,
  created_at datetime NOT NULL,
  visitor char(64) NOT NULL DEFAULT '',
  PRIMARY KEY  (id),
  UNIQUE KEY one_each (consultation_id,item,visitor),
  KEY consultation_id (consultation_id)
) $charset;";

		$sql[] = 'CREATE TABLE ' . call_user_func( $t, 'audit' ) . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  at datetime NOT NULL,
  user_id bigint(20) unsigned NOT NULL DEFAULT 0,
  action varchar(60) NOT NULL,
  site varchar(60) NOT NULL DEFAULT '',
  target varchar(190) NOT NULL DEFAULT '',
  detail text,
  PRIMARY KEY  (id),
  KEY at (at),
  KEY action (action)
) $charset;";

		foreach ( $sql as $statement ) {
			dbDelta( $statement );
		}
		update_site_option( self::OPTION, self::VERSION );
	}
}
