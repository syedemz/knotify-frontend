/**
 * PROTOTYPE(18.F6.1) — replaced by 18.F6.2.
 *
 * Builds the HTML page for the YouTube IFrame Player API. The page is loaded with
 * `baseUrl` set to the app id, which is how YouTube identifies the embedding app.
 */

/** YouTube requires embedders to identify themselves; the app id is the page address. */
export const PLAYER_BASE_URL = 'https://com.knotify.app';

/** Public Shorts from the NASA, BBC News and National Geographic channels (embeddable). */
export const PROTOTYPE_SHORTS_IDS: readonly string[] = [
  '_hFKxXG_SrY',
  '0uWzj4AiiZ8',
  '1esKYOWFBPY',
  '3uiK8dsXTv0',
  '43mvpb1Ujpo',
  '_xPAlAs_4hA',
  '0gH-KmNJ6iI',
  '1EdaGD0gDUs',
  '1KSRtRTtdfc',
  '2Qg4LtMF1I0',
];

/** Messages the page posts back to React Native. */
export type PlayerMessage =
  | { type: 'ready' }
  | { type: 'state'; state: number; muted: boolean }
  | { type: 'error'; code: number }
  | { type: 'autoplayBlocked' };

/** YouTube IFrame API state code for "playing". */
export const STATE_PLAYING = 1;

/** Called by React Native (injectJavaScript) when a prepared page becomes the current reel. */
export const PLAY_NOW_SCRIPT = 'window.playNow();true;';

/**
 * `autoplay` false builds a prepared page: the player loads and stays paused until
 * `PLAY_NOW_SCRIPT` runs. Sound is never muted.
 */
export function buildPlayerHtml(videoId: string, autoplay: boolean): string {
  return `<!doctype html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden;touch-action:pan-y}#player,iframe{width:100%;height:100%;touch-action:pan-y}</style>
</head><body>
<div id="player"></div>
<script>
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
var player=null,wantPlay=false;
function playNow(){wantPlay=true;if(player&&player.playVideo){player.playVideo();}}
var tag=document.createElement('script');tag.src='https://www.youtube.com/iframe_api';
document.head.appendChild(tag);
function onYouTubeIframeAPIReady(){
  player=new YT.Player('player',{
    videoId:'${videoId}',
    width:'100%',height:'100%',
    playerVars:{autoplay:${autoplay ? 1 : 0},playsinline:1,controls:1,rel:0,fs:0,modestbranding:1,origin:'${PLAYER_BASE_URL}'},
    events:{
      onReady:function(e){post({type:'ready'});if(${autoplay ? 'true' : 'wantPlay'}){e.target.playVideo();}},
      onStateChange:function(e){post({type:'state',state:e.data,muted:e.target.isMuted()});},
      onError:function(e){post({type:'error',code:e.data});},
      onAutoplayBlocked:function(){post({type:'autoplayBlocked'});}
    }
  });
}
</script>
</body></html>`;
}
