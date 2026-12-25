// Gameplay on the living-room TV: an official YouTube embed that sits behind
// the canvas and shows through a hole the room shader leaves in the screen.
const VIDEO = { id: '0DhlHlUX3eA', start: 215 } // EA SPORTS FC 26 on PS5, by Throneful
const SIZE = { w: 1280, h: 720 }

export class Tv {
  constructor() {
    this.box = document.querySelector('#tv')
    this.playing = this.wanted = false
    this.muted = true
  }

  load() {
    if (this.loading) return
    this.loading = true
    window.onYouTubeIframeAPIReady = () => {
      this.player = new YT.Player(this.box.firstElementChild, {
        width: SIZE.w, height: SIZE.h, videoId: VIDEO.id, host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 0, mute: 1, controls: 0, disablekb: 1, fs: 0, playsinline: 1, rel: 0, iv_load_policy: 3, start: VIDEO.start, origin: location.origin },
        events: {
          onReady: () => { this.ready = true; this.player.mute(); this.player.getIframe().tabIndex = -1; if (this.wanted) this.player.playVideo() },
          onStateChange: ({ data }) => {
            if (data === YT.PlayerState.PLAYING) {
              this.player.unloadModule?.('captions')
              // YouTube shows its title for a moment first; switch the TV on after that
              clearTimeout(this.timer); this.timer = setTimeout(() => { this.playing = true }, 3000)
            } else if (data !== YT.PlayerState.BUFFERING) { clearTimeout(this.timer); this.playing = false }
            if (data === YT.PlayerState.ENDED) { this.player.seekTo(VIDEO.start); this.player.playVideo() }
          },
          onError: ({ data }) => console.warn('TV video unavailable, YouTube code', data),
        },
      })
    }
    document.head.append(Object.assign(document.createElement('script'), { src: 'https://www.youtube.com/iframe_api' }))
  }

  // only plays while the room is on screen
  play(on) {
    if (on === this.wanted) return
    this.wanted = on
    if (this.ready) on ? this.player.playVideo() : this.player.pauseVideo()
  }

  toggleSound() {
    if (!this.ready) return
    if (!this.playing) this.player.playVideo() // in case the browser blocked autoplay
    this.muted = !this.muted
    this.muted ? this.player.mute() : (this.player.unMute(), this.player.setVolume(60))
  }

  // x, y: centre of the glass in CSS pixels. w, h: its size.
  place(x, y, w, h) {
    const k = Math.max(w / SIZE.w, h / SIZE.h) * 1.03
    this.box.style.transform = `translate(${x - SIZE.w * k / 2}px, ${y - SIZE.h * k / 2}px) scale(${k})`
  }
}
