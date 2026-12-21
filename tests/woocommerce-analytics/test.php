<?php
// Disposable WordPress Playground fixture only.
defined('ABSPATH') && defined('CTX_DISPOSABLE_FIXTURE') && CTX_DISPOSABLE_FIXTURE === true || exit;
function ctx_assert($condition,$name){
    file_put_contents('/qa/report.txt',($condition?'PASS ':'FAIL ').$name."\n",FILE_APPEND);
    if(!$condition)throw new RuntimeException($name);
}
function ctx_read($path,$params){
    $request=new WP_REST_Request('GET','/contextube/v1/'.$path);
    $request->set_query_params($params);
    return rest_do_request($request)->get_data();
}
wp_set_current_user(1);
update_option('ctx_live','yes');
update_option('ctx_ratings','yes');
$product=new WC_Product_Simple();
$product->set_name('Test journal');
$product->set_regular_price('7');
$product->set_status('publish');
$id=$product->save();
update_post_meta($id,'_ctx_approved','yes');
update_post_meta($id,'_ctx_public',['delivery'=>'In Canada']);
wp_set_current_user(0);
$args=['ids'=>(string)$id,'layers'=>'2'];
ctx_read('layers',$args);
ctx_assert(!\Contextube\Analytics\report()['fields'],'No collection before opt-in');
update_option('ctx_analytics','yes');
ctx_read('layers',$args);
ctx_read('layers',$args);
ctx_read('layers',['ids'=>(string)$id,'layers'=>'4']);
$receipt=ctx_read('catalog',[])['receipt'];
$request=new WP_REST_Request('POST','/contextube/v1/feedback');
$request->set_header('Content-Type','application/json');
$request->set_body(wp_json_encode(['receipt'=>$receipt,'relevance'=>5]));
ctx_assert(rest_do_request($request)->get_status()===200,'Feedback accepted');
$data=\Contextube\Analytics\report();
$indexed=array_column($data['fields'],null,'field');
ctx_assert(count($indexed)===6,'Only requested layers counted');
ctx_assert($indexed['returns']['reads']===2&&$indexed['returns']['missing']===2&&$indexed['delivery']['missing']===0,'Aggregate counts');
ctx_assert($data['ratings']['relevance']['sum']===5&&$data['ratings']['accuracy']['count']===0,'Skipped scores');
update_option('ctx_analytics','no');
ctx_read('layers',$args);
ctx_assert($data===\Contextube\Analytics\report(),'Disabling stops collection');
ob_start();\Contextube\Analytics\dashboard();$html=ob_get_clean();
ctx_assert($html==='','Unauthenticated dashboard inaccessible');
wp_set_current_user(1);
require_once ABSPATH.'wp-admin/includes/template.php';
ob_start();\Contextube\Analytics\dashboard();$html=ob_get_clean();
ctx_assert(str_contains($html,'2 / 2'),'Admin report visible');
global $wpdb;
$table=\Contextube\Analytics\table();
$wpdb->query("UPDATE $table SET day_utc='2000-01-01'");
do_action('ctx_analytics_prune');
ctx_assert((int)$wpdb->get_var("SELECT COUNT(*) FROM $table")===0,'Expired aggregates pruned');
file_put_contents('/qa/export.json',wp_json_encode($data));
ctx_assert(wp_is_uuid($data['storeId'],4)&&$data['storeId']===\Contextube\Analytics\store_id(),'Persistent store identifier');
ob_start();\Contextube\Analytics\review_box(get_post($id));$panel=ob_get_clean();
ctx_assert(str_contains($panel,$data['storeId'])&&str_contains($panel,'data-product="'.$id.'"')&&wp_script_is('ctx-optimizer','enqueued'),'Editor loads matching draft importer');
wp_set_current_user(0);
ob_start();\Contextube\Analytics\review_box(get_post($id));$panel=ob_get_clean();
ctx_assert($panel==='','Review panel restricted to editors');
