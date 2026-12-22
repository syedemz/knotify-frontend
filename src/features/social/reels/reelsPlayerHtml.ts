/**
 * The HTML page that hosts YouTube's official IFrame player (stories 18.F6.1, 18.F6.2).
 *
 * The page is loaded with `baseUrl` set to the app id, which is how YouTube
 * identifies the embedding app. Sound is on by default; `muted` starts the
 * player muted (the user's choice carries over from the previous reel).
 *
 * @module features/social/reels/reelsPlayerHtml
 */

/** YouTube requires embedders to identify themselves; the app id is the page address. */
export const PLAYER_BASE_URL = 'https://com.knotify.app';

/** Messages the page posts back to React Native. */
export type PlayerMessage =
  | { type: 'ready' }
  | { type: 'state'; state: number; muted: boolean }
  | { type: 'error'; code: number }
  | { type: 'autoplayBlocked' };

/** IFrame API state code for "playing". */
export const STATE_PLAYING = 1;

/**
 * IFrame API error codes that mean this reel can never play here:
 * 2 bad id, 5 HTML5 player error, 100 removed or private,
 * 101 and 150 the owner blocks embedding (or YouTube asks for a sign-in).
 */
export const UNPLAYABLE_ERROR_CODES: readonly number[] = [2, 5, 100, 101, 150];

/** Script that applies the mute choice to a running player. */
export function setMutedScript(muted: boolean): string {
  return `window.setMuted(${muted ? 'true' : 'false'});true;`;
}

/**
 * Builds the page for one video. `autoplay: 1` plus `playVideo()` in `onReady`
 * is what lets sound start without a tap (the WebView also needs
 * `mediaPlaybackRequiresUserAction={false}`). The two `preconnect` hints and the
 * statically declared API script (after the player element) save a connection setup on every reel.
 */
export function buildPlayerHtml(videoId: string, muted: boolean): string {
  return `<!doctype html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="preconnect" href="https://www.youtube.com">
<link rel="preconnect" href="https://i.ytimg.com">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden;touch-action:pan-y}#player,iframe{width:100%;height:100%;touch-action:pan-y}</style>
<script>
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
var player=null;
function setMuted(m){if(player&&player.mute){if(m){player.mute();}else{player.unMute();}}}
function onYouTubeIframeAPIReady(){
  player=new YT.Player('player',{
    videoId:'${videoId}',
    width:'100%',height:'100%',
    playerVars:{autoplay:1,playsinline:1,controls:1,rel:0,fs:0,modestbranding:1,origin:'${PLAYER_BASE_URL}'},
    events:{
      onReady:function(e){${muted ? 'e.target.mute();' : ''}post({type:'ready'});e.target.playVideo();},
      onStateChange:function(e){post({type:'state',state:e.data,muted:e.target.isMuted()});},
      onError:function(e){post({type:'error',code:e.data});},
      onAutoplayBlocked:function(){post({type:'autoplayBlocked'});}
    }
  });
}
</script>
</head><body>
<div id="player"></div>
<script async src="https://www.youtube.com/iframe_api"></script>
</body></html>`;
}
