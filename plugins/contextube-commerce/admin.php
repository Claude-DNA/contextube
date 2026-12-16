<?php
namespace Contextube\Commerce;
defined('ABSPATH') || exit;
add_action('add_meta_boxes_product',function(){
    add_meta_box('ctx-commerce','Contextube Commerce',__NAMESPACE__.'\\editor','product','normal','default');
});
function editor($post){
    $m=info($post->ID);
    wp_nonce_field('ctx_edit_'.$post->ID,'ctx_token');
    echo '<p><label><input type="checkbox" name="ctx_approved" value="yes" '.checked(get_post_meta($post->ID,'_ctx_approved',true),'yes',false).'> Publish this product and its public variations through Contextube.</label></p>';
    echo '<p>Includes names, SKUs, descriptions, public attributes, prices, stock status and the fields below. Leave unknown details blank. Use a common fulfillment mode only if it applies to all variations.</p>';
    echo '<label>Fulfillment <select name="ctx_mode">';
    foreach(MODES as $key=>$name)echo '<option value="'.esc_attr($key).'" '.selected($m['mode']??'auto',$key,false).'>'.esc_html($name).'</option>';
    echo '</select></label> <label> Experience <select name="ctx_level">';
    foreach(LEVELS as $level)echo '<option '.selected($m['level']??'any',$level,false).'>'.esc_html($level).'</option>';
    echo '</select></label>';
    foreach(FIELDS as $key=>$name)echo '<p><label>'.esc_html($name).'<textarea class="widefat" rows="'.($key==='reference'?5:2).'" maxlength="'.($key==='reference'?30000:500).'" name="ctx_'.esc_attr($key).'">'.esc_textarea($m[$key]??'').'</textarea></label></p>';
}
add_action('save_post_product',function($id){
    if(!current_user_can('edit_post',$id)||wp_is_post_autosave($id)||wp_is_post_revision($id)
       ||!isset($_POST['ctx_token'])||!wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['ctx_token'])),'ctx_edit_'.$id))return;
    $m=[];
    foreach(FIELDS as $key=>$label){
        $value=sanitize_textarea_field(wp_unslash($_POST['ctx_'.$key]??''));
        if($value!=='')$m[$key]=wp_html_excerpt($value,$key==='reference'?30000:500);
    }
    $m['level']=in_array($_POST['ctx_level']??'',LEVELS,true)?$_POST['ctx_level']:'any';
    $m['mode']=isset(MODES[$_POST['ctx_mode']??''])?$_POST['ctx_mode']:'auto';
    update_post_meta($id,'_ctx_public',wp_slash($m));
    update_post_meta($id,'_ctx_approved',isset($_POST['ctx_approved'])?'yes':'no');
});
add_action('admin_menu',function(){
    add_submenu_page('woocommerce','Contextube Commerce','Contextube','manage_woocommerce','ctx-commerce',__NAMESPACE__.'\\dashboard');
});
function dashboard(){
    global $wpdb;
    if(!current_user_can('manage_woocommerce'))return;
    if(isset($_POST['ctx_config'])){
        check_admin_referer('ctx_setup');
        foreach(['ctx_live','ctx_ratings'] as $key)update_option($key,isset($_POST[$key])?'yes':'no');
        echo '<div class="notice notice-success"><p>Contextube settings saved.</p></div>';
    }
    echo '<div class="wrap"><h1>Contextube Commerce</h1><p>Choose products in the Contextube Commerce panel of the classic product editor. Only approved, public, purchasable simple products and variations appear.</p><form method="post">';
    wp_nonce_field('ctx_setup');
    echo '<p><label><input type="checkbox" name="ctx_live" '.checked(enabled(),true,false).'> Enable public agent catalog and discovery link</label></p>';
    echo '<p><label><input type="checkbox" name="ctx_ratings" '.checked(ratings_on(),true,false).'> Accept optional anonymous agent ratings for catalog requests</label></p>';
    submit_button('Save settings','primary','ctx_config');
    echo '</form>';
    if(enabled()){
        foreach(['Agent instructions'=>endpoint(),'In stock'=>add_query_arg('mode','stock',endpoint('catalog')),'Order only'=>add_query_arg('mode','order',endpoint('catalog'))] as $label=>$url)
            echo '<p><a href="'.esc_url($url).'">'.esc_html($label).'</a> <code>'.esc_html($url).'</code></p>';
    }
    echo '<h2>Agent feedback · Last 30 days</h2><p>Each report comes from a signed catalog receipt. Respondents are unverified. Missing scores do not affect averages.</p>';
    $stats=$wpdb->get_row($wpdb->prepare('SELECT COUNT(*) AS reports, AVG(relevance) AS r, COUNT(relevance) AS nr, AVG(completeness) AS c, COUNT(completeness) AS nc, AVG(accuracy) AS a, COUNT(accuracy) AS na FROM '.table().' WHERE created >= %d',time()-30*DAY_IN_SECONDS),ARRAY_A);
    if($stats){
        echo '<p>'.(int)$stats['reports'].((int)$stats['reports']===1?' report':' reports').'</p><table class="widefat striped"><thead><tr><th>Dimension</th><th>Average / 5</th><th>Scores</th></tr></thead><tbody>';
        foreach(['r'=>'Relevance','c'=>'Completeness','a'=>'Accuracy'] as $k=>$name)
            echo '<tr><td>'.esc_html($name).'</td><td>'.esc_html($stats[$k]===null?'—':number_format_i18n((float)$stats[$k],2)).'</td><td>'.(int)$stats['n'.$k].'</td></tr>';
        echo '</tbody></table>';
    }
    echo '</div>';
}
