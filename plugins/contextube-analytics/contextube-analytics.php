<?php
/**
 * Plugin Name: Contextube Merchant Analytics
 * Description: Optional local reporting for the Contextube Commerce pilot.
 * Requires PHP: 8.1
 * Requires at least: 6.5
 * Requires Plugins: woocommerce
 * Version: 0.2.0
 * License: GPL-2.0-or-later
 */
namespace Contextube\Analytics;
defined('ABSPATH') || exit;

const FIELDS = [
    'L1'=>['sku'],
    'L2'=>['delivery','returns','warranty'],
    'L3'=>['summary','specifications'],
    'L4'=>['suits','solves','avoid_if'],
    'L5'=>['description','reference'],
];
function table(){global $wpdb; return $wpdb->prefix.'ctx_field_reads';}
function cutoff(){return gmdate('Y-m-d',time()-29*DAY_IN_SECONDS);}
function install(){
    global $wpdb;
    require_once ABSPATH.'wp-admin/includes/upgrade.php';
    $table=table();
    dbDelta("CREATE TABLE $table (
        day_utc date NOT NULL,
        product_id bigint unsigned NOT NULL,
        field_name varchar(24) NOT NULL,
        views bigint unsigned NOT NULL DEFAULT 0,
        gaps bigint unsigned NOT NULL DEFAULT 0,
        PRIMARY KEY  (day_utc,product_id,field_name)
    ) ".$wpdb->get_charset_collate().";");
    if(!wp_next_scheduled('ctx_analytics_prune'))wp_schedule_event(time()+3600,'daily','ctx_analytics_prune');
}
register_activation_hook(__FILE__,__NAMESPACE__.'\\install');
register_deactivation_hook(__FILE__,function(){wp_clear_scheduled_hook('ctx_analytics_prune');});
add_action('ctx_analytics_prune',function(){
    global $wpdb;
    $wpdb->query($wpdb->prepare('DELETE FROM '.table().' WHERE day_utc < %s',cutoff()));
});
function present($value){
    if(is_array($value))return count(array_filter($value,__NAMESPACE__.'\\present'))>0;
    return is_scalar($value)&&trim((string)$value)!=='';
}
function counts($items){
    $rows=[];
    foreach($items as $item){
        $id=(int)($item['id']??0);
        if($id<1)continue;
        foreach(FIELDS as $key=>$fields){
            if(!isset($item[$key])||!is_array($item[$key]))continue;
            foreach($fields as $field)$rows[$id][$field]=present($item[$key][$field]??null)?0:1;
        }
    }
    return $rows;
}
// One aggregate upsert per successful layer request. Never store the body or requester.
function observe($response,$handler,$request){
    global $wpdb;
    if($request->get_route()!=='/contextube/v1/layers'||$request->get_method()!=='GET'
        ||get_option('ctx_analytics')!=='yes'||!function_exists('Contextube\\Commerce\\enabled')
        ||!\Contextube\Commerce\enabled()||!($response instanceof \WP_REST_Response)||$response->get_status()!==200)return $response;
    $rows=counts($response->get_data()['items']??[]);
    if(!$rows)return $response;
    ksort($rows);
    $values=[];
    $day=gmdate('Y-m-d');
    foreach($rows as $id=>$fields)foreach($fields as $key=>$gap){
        $values[]=$wpdb->prepare('(%s,%d,%s,1,%d)',$day,$id,$key,$gap);
    }
    $wpdb->query('INSERT INTO '.table().' (day_utc,product_id,field_name,views,gaps) VALUES '.implode(',',$values).
        ' ON DUPLICATE KEY UPDATE views=views+1,gaps=gaps+VALUES(gaps)');
    return $response;
}
add_filter('rest_request_after_callbacks',__NAMESPACE__.'\\observe',10,3);

function report(){
    global $wpdb;
    $start=cutoff();
    $rows=$wpdb->get_results($wpdb->prepare('SELECT product_id,field_name,SUM(views) AS reads_total,SUM(gaps) AS missing_total FROM '.table().
        ' WHERE day_utc >= %s GROUP BY product_id,field_name ORDER BY missing_total DESC, reads_total DESC, product_id,field_name LIMIT 5001',$start),ARRAY_A);
    if(!is_array($rows)||$wpdb->last_error)wp_die('Analytics unavailable.');
    $fields=[];
    foreach(array_slice($rows,0,5000) as $row){
        $id=(int)$row['product_id'];
        $fields[]=['id'=>(string)$id,'field'=>$row['field_name'],'reads'=>(int)$row['reads_total'],'missing'=>(int)$row['missing_total']];
    }
    $ratings=null;
    if(function_exists('Contextube\\Commerce\\table')){
        $stats=$wpdb->get_row($wpdb->prepare('SELECT COUNT(*) AS reports, SUM(relevance) AS r,COUNT(relevance) AS nr,SUM(completeness) AS c,COUNT(completeness) AS nc,SUM(accuracy) AS a,COUNT(accuracy) AS na FROM '.\Contextube\Commerce\table().' WHERE created >= %d',strtotime($start.' UTC')),ARRAY_A);
        if($stats){
            $ratings=['reports'=>(int)$stats['reports']];
            foreach(['r'=>'relevance','c'=>'completeness','a'=>'accuracy'] as $k=>$name){
                $ratings[$name]=['sum'=>(int)$stats[$k],'count'=>(int)$stats['n'.$k]];
            }
        }
    }
    return ['format'=>'contextube-analytics/1','storeId'=>store_id(),'from'=>$start,'through'=>gmdate('Y-m-d'),'truncated'=>count($rows)>5000,'fields'=>$fields,'ratings'=>$ratings];
}
add_action('admin_post_ctx_analytics_export',function(){
    if(!current_user_can('manage_woocommerce'))wp_die('Access denied.');
    check_admin_referer('ctx_export');
    $data=report();
    nocache_headers();
    header('Content-Type: application/json');
    header('Content-Disposition: attachment; filename="contextube-analytics.json"');
    echo wp_json_encode($data);
    exit;
});
add_action('admin_menu',function(){
    add_submenu_page('woocommerce','Merchant Analytics','Merchant Analytics','manage_woocommerce','ctx-analytics',__NAMESPACE__.'\\dashboard');
});
function dashboard(){
    if(!current_user_can('manage_woocommerce'))return;
    if(isset($_POST['ctx_setup'])){
        check_admin_referer('ctx_analytics_setup');
        update_option('ctx_analytics',isset($_POST['ctx_collect'])?'yes':'no');
    }
    echo '<div class="wrap"><h1>Merchant Analytics</h1>';
    if(!function_exists('Contextube\\Commerce\\enabled')||!\Contextube\Commerce\enabled())echo '<p>Activate the Contextube Commerce pilot and enable its catalog to collect layer counts.</p>';
    echo '<form method="post">';
    wp_nonce_field('ctx_analytics_setup');
    echo '<label><input type="checkbox" name="ctx_collect" '.checked(get_option('ctx_analytics'),'yes',false).'> Count fields returned and left blank in public layer requests. Keep daily totals on this store for 30 UTC dates.</label>';
    submit_button('Save analytics settings','primary','ctx_setup');
    echo '</form>';
    $data=report();
    echo '<p>Current window from '.esc_html($data['from']).' through '.esc_html($data['through']).' UTC. Reads include bots and repeated requests. Blank fields can be intentional.</p>';
    echo '<p><a class="button" href="'.esc_url(wp_nonce_url(admin_url('admin-post.php?action=ctx_analytics_export'),'ctx_export')).'">Download analytics JSON</a> Open the file in Contextube Merchant Analytics for recommendations.</p>';
    echo '<h2>Most frequent gaps</h2><table class="widefat striped"><thead><tr><th>Product ID</th><th>Field</th><th>Blank / reads</th></tr></thead><tbody>';
    $shown=0;
    foreach($data['fields'] as $row){
        if(!$row['missing']||$shown>=25)break;
        $id=(int)$row['id'];
        $url=get_edit_post_link(wp_get_post_parent_id($id)?:$id);
        echo '<tr><td>'.($url?'<a href="'.esc_url($url).'">#'.$id.'</a>':'#'.$id).'</td><td>'.esc_html(str_replace('_',' ',$row['field'])).'</td><td>'.$row['missing'].' / '.$row['reads'].'</td></tr>';
        $shown++;
    }
    if(!$shown)echo '<tr><td colspan="3">No blank fields recorded in this window.</td></tr>';
    echo '</tbody></table><p>See WooCommerce → Contextube for optional interaction ratings. Ratings are store-wide.</p></div>';
}

// A local identifier matches edits to this store. It is not an access credential.
function store_id(){
    $key='ctx_analytics_store_id';
    if(!get_option($key))add_option($key,wp_generate_uuid4(),'','no');
    return get_option($key);
}
add_action('add_meta_boxes_product',function($post){
    if(!current_user_can('manage_woocommerce')||!current_user_can('edit_post',$post->ID))return;
    add_meta_box('ctx-optimizer','Contextube · Review approved edits',__NAMESPACE__.'\\review_box','product','normal','default');
});
function review_box($post){
    if(!current_user_can('manage_woocommerce')||!current_user_can('edit_post',$post->ID))return;
    wp_enqueue_script('ctx-optimizer',plugins_url('optimizer.js',__FILE__),[], '0.2.0',true);
    echo '<section id="ctx-review-edits" data-store="'.esc_attr(store_id()).'" data-product="'.(int)$post->ID.'">';
    echo '<label>Approved edits JSON <input type="file" accept=".json,application/json"></label>';
    echo '<p aria-live="polite">The file is read locally. Check variation-specific changes manually. Parent fields apply to all variations.</p><div></div></section>';
}
