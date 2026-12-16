<?php
defined("ABSPATH") || exit;
if (!defined("CONTEXTUBE_FIXTURE_SITE") || CONTEXTUBE_FIXTURE_SITE !== true) exit;
use function Contextube\Commerce\{enabled,feedback,dashboard,editor};
function logtest($line){file_put_contents('/qa/report.txt',$line."\n",FILE_APPEND);}
function checkit($result,$name){logtest(($result?'PASS ':'FAIL ').$name);}
function callapi($endpoint,$params=[]){
    $f=$endpoint==='feedback';
    $r=new WP_REST_Request($f?'POST':'GET','/contextube/v1/'.$endpoint);
    if($f){$r->set_header('Content-Type','application/json');$r->set_body(json_encode($params));}
    else $r->set_query_params($params);
    return rest_do_request($r);
}
function sample($name,$stock='instock',$parent=0){
    $p=$parent?new WC_Product_Variation():new WC_Product_Simple();
    if($parent){$p->set_parent_id($parent);$p->set_attributes(['color'=>$name]);}
    $p->set_name($name);$p->set_regular_price('20');$p->set_description("Description of $name");
    $p->set_status('publish');$p->set_stock_status($stock);
    if($stock==='onbackorder')$p->set_backorders('yes');
    $id=$p->save();
    if(!$parent)update_post_meta($id,'_ctx_approved','yes');
    return $id;
}
logtest('WordPress '.get_bloginfo('version').' WooCommerce '.WC_VERSION.' PHP '.PHP_VERSION);
checkit(!enabled(),'Disabled by default');
update_option('ctx_live','yes');update_option('ctx_ratings','yes');
wp_set_current_user(1);
$a=sample('Canvas bag');$b=sample('Notebook','onbackorder');$c=sample('Absent','outofstock');
$d=sample('Private');update_post_meta($d,'_ctx_approved','no');
$e=sample('Protected');wp_update_post(['ID'=>$e,'post_password'=>'secret']);
$f=sample('Custom');update_post_meta($f,'_ctx_public',['mode'=>'made']);
$g=sample('Hidden');$hidden=wc_get_product($g);$hidden->set_catalog_visibility('hidden');$hidden->save();
$v=new WC_Product_Variable();$v->set_name('Binder');$v->set_status('publish');
$attr=new WC_Product_Attribute();$attr->set_name('Color');$attr->set_options(['blue','red']);$attr->set_variation(true);
$v->set_attributes([$attr]);$vid=$v->save();update_post_meta($vid,'_ctx_approved','yes');
$blue=sample('blue','instock',$vid);$red=sample('red','onbackorder',$vid);WC_Product_Variable::sync($vid);
$_POST=['ctx_token'=>wp_create_nonce('ctx_edit_'.$a),'ctx_approved'=>'yes','ctx_aliases'=>'satchel','ctx_reference'=>'Handmade.'];
do_action('save_post_product',$a,get_post($a),true);$_POST=[];
wp_set_current_user(0);
checkit(callapi('guide')->get_status()===200,'Layer 0');
$list=callapi('catalog')->get_data();
checkit(array_column($list['items']??[],'id')===[$a,$blue],'Stock only, including correct variation');
$order=callapi("catalog",["mode"=>"order"])->get_data();
checkit(array_column($order['items']??[],'id')===[$b,$f,$red],'Orders only, including correct variation');
checkit(count(callapi('catalog',['q'=>'satchel'])->get_data()['items']??[])===1,'Alias search');
checkit(count(callapi('catalog',['max_price'=>'19'])->get_data()['items']??[])===0,'Price filter');
$cursor=callapi('catalog',['limit'=>'1'])->get_data()['next'];
checkit(callapi('catalog',['after'=>$cursor])->get_data()['items'][0]['id']===$blue,'Cursor');
$r=callapi('layers',['ids'=>"$a,$c,$d,$e,$g",'layers'=>'2,4'])->get_data()['items'];
checkit(count($r)===1&&isset($r[0]['L2'],$r[0]['L4'])&&!isset($r[0]['L1'],$r[0]['L3'],$r[0]['L5']),'Selective retrieval and direct ID privacy');
checkit(callapi('layers',['ids'=>"$a",'layers'=>'5'])->get_data()['items'][0]['L5']['reference']==='Handmade.','L5 reference');
checkit(callapi('layers',['ids'=>"$a,$b",'layers'=>'5'])->get_status()===400,'L5 batch limit');
checkit(callapi('feedback',['receipt'=>'fake','relevance'=>5])->get_status()===403,'Invalid receipt');
$report=['receipt'=>$list['receipt'],'relevance'=>5];
checkit(callapi('feedback',$report+['comment'=>'extra'])->get_status()===400,'Refuse free text');
checkit(callapi('feedback',$report)->get_status()===200,'Accept rating');
checkit(callapi('feedback',$report)->get_status()===409,'Prevent duplicate');
$p=wc_get_product($a);$p->set_stock_status('outofstock');$p->save();
checkit(count(callapi('catalog',['q'=>'satchel'])->get_data()['items'])===0,'Live stock update');
wp_set_current_user(1);
require_once ABSPATH.'wp-admin/includes/template.php';ob_start();dashboard();$output=ob_get_clean();
checkit(str_contains($output,'5.00')&&str_contains($output,'1 report'),'Rating visible in admin');
logtest('DONE');
