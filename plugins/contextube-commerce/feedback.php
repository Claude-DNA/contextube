<?php
namespace Contextube\Commerce;
defined('ABSPATH') || exit;
function ratings_on(){ return get_option('ctx_ratings')==='yes'; }
function table(){ global $wpdb; return $wpdb->prefix.'ctx_feedback'; }
function install(){
    global $wpdb;
    require_once ABSPATH.'wp-admin/includes/upgrade.php';
    $table=table();
    dbDelta("CREATE TABLE $table (
        receipt_hash char(64) NOT NULL,
        created bigint unsigned NOT NULL,
        relevance tinyint unsigned DEFAULT NULL,
        completeness tinyint unsigned DEFAULT NULL,
        accuracy tinyint unsigned DEFAULT NULL,
        PRIMARY KEY  (receipt_hash),
        KEY created (created)
    ) ".$wpdb->get_charset_collate().";");
    if(!wp_next_scheduled('ctx_expire'))wp_schedule_event(time()+3600,'daily','ctx_expire');
}
add_action('ctx_expire',function(){
    global $wpdb;
    $wpdb->query($wpdb->prepare('DELETE FROM '.table().' WHERE created < %d',time()-30*DAY_IN_SECONDS));
});
function signature($data){return hash_hmac('sha256','ctx:'.get_current_blog_id().':'.$data,wp_salt('auth'));}
function receipt(){
    $data=time().'.'.bin2hex(random_bytes(12));
    return $data.'.'.signature($data);
}
function feedback($req){
    global $wpdb;
    if(strlen($req->get_body())>1024)return error('Report too large.',413);
    $body=$req->get_json_params();
    if(!is_array($body)||array_diff(array_keys($body),['receipt','relevance','completeness','accuracy']))return error('Only a receipt and scores are accepted.');
    $ticket=$body['receipt']??'';
    if(!is_string($ticket)||!preg_match('/^(\d{10})\.([a-f0-9]{24})\.([a-f0-9]{64})$/D',$ticket,$m)
      || !hash_equals(signature($m[1].'.'.$m[2]),$m[3])||time()-(int)$m[1]>900||(int)$m[1]>time())return error('Invalid or expired receipt.',403);
    unset($body['receipt']);
    if(!$body)return error('At least one score is required.');
    foreach($body as $n)if(!is_int($n)||$n<1||$n>5)return error('Scores must be integers from one to five.');
    $hash=hash('sha256',$ticket);
    $table=table();
    // No raw IP or catalog query is stored. Limit writes and expire old reports.
    $bucket='ctx_rate_'.substr(signature(($_SERVER['REMOTE_ADDR']??'local').':'.floor(time()/300)),0,28);
    $count=(int)get_transient($bucket);
    if($count>=20)return error('Try later.',429);
    set_transient($bucket,$count+1,310);
    if($wpdb->get_var($wpdb->prepare("SELECT receipt_hash FROM $table WHERE receipt_hash=%s",$hash)))return error('Receipt already rated.',409);
    $previous=$wpdb->suppress_errors();
    $ok=$wpdb->insert($table,['receipt_hash'=>$hash,'created'=>time()]+$body);
    $wpdb->suppress_errors($previous);
    if(!$ok)return error('Report not saved.',409);
    return response(['accepted'=>true]);
}
