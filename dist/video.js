// Nexa UI — Video Player (nexa-ui-video):
//   - Work Instruction / SOP playback (MP4 / WebM / Ogg / native HLS .m3u8 from Assets or URL)
//   - Live CCTV / IP Camera MJPEG stream mode (<img> stream with reload support)
//   - Logic actions: play, pause, seek, mute, reload
//   - Logic events: play, pause, ended, error
import { html, css, nothing, assetUrl } from "../../nexa-sdk/nexa-component-sdk.js";
import { PREFIX, BASE_CSS, UIElement, CSS_GROUP, part, radiusProp, icon, defineUI } from "./core.js";
import { CATEGORY_EMBED } from "./embed.js";

const CAPS = { resizable: true, rotatable: false, flippable: false, lockable: true };

const STREAM_TYPES = [
    { value: "auto", label: "Auto-detect" },
    { value: "video", label: "Video (MP4 / WebM / HLS)" },
    { value: "mjpeg", label: "Live MJPEG (IP Camera)" }
];

const FIT_OPTIONS = [
    { value: "contain", label: "Contain (letterbox)" },
    { value: "cover", label: "Cover (fill frame)" },
    { value: "fill", label: "Stretch" }
];

function isMjpegUrl(url, mode) {
    if (mode === "mjpeg") return true;
    if (mode === "video") return false;
    return /\.(mjpg|mjpeg)(\?|$)|mjpeg|\/video\.cgi|axis-cgi\/mjpg/i.test(String(url || ""));
}

const VIDEO_CSS = css`
    .wrap {
        position: relative; width: 100%; height: 100%; overflow: hidden;
        border-radius: var(--r); background: var(--vid-bg, var(--bg-subtle));
        box-shadow: inset 0 0 0 1px var(--bd);
        display: flex; align-items: center; justify-content: center;
    }
    video, img.mjpeg {
        display: block; width: 100%; height: 100%;
        object-fit: var(--vid-fit, contain);
        background: transparent;
    }
    .caption {
        position: absolute; top: 8px; left: 8px; z-index: 2;
        display: inline-flex; align-items: center; gap: 6px;
        padding: 3px 8px; border-radius: 3px;
        background: color-mix(in srgb, var(--bg) 82%, transparent);
        color: var(--fg); border: 1px solid var(--bd);
        font-size: var(--fs-label); font-weight: 500; letter-spacing: 0.32px;
        max-width: calc(100% - 16px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        pointer-events: none;
    }
    .live-dot {
        width: 7px; height: 7px; border-radius: 50%; flex: 0 0 auto;
        background: var(--err);
    }
    .veil {
        position: absolute; inset: 0; display: flex; flex-direction: column;
        align-items: center; justify-content: center; gap: 6px; padding: 16px;
        background: var(--bg-subtle); color: var(--fg-muted);
        font-size: var(--fs-label); letter-spacing: 0.32px; text-align: center;
    }
    .veil .ico svg { width: 28px; height: 28px; }
    .veil .title { color: var(--fg); font-weight: 600; font-size: var(--fs-body); }
    .veil .url {
        font-family: var(--mono); font-size: 11px; color: var(--fg-muted);
        max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .veil.error { color: var(--err); }
`;

export const video = defineUI({
    id: PREFIX + "video",
    label: "Video Player",
    category: CATEGORY_EMBED,
    icon: "fa-video-camera",
    size: { w: 480, h: 270 },
    version: 1,
    capabilities: CAPS,
    groups: ["Source", "Playback", "Appearance", CSS_GROUP],
    properties: {
        src: {
            type: "asset", media: "video", default: "", group: "Source", label: "Video / Stream URL",
            placeholder: "/nexa/_assets/sop.mp4 or http://.../stream.mjpg",
            help: "Pick an uploaded video asset ({asset:...}), paste an MP4/WebM/HLS URL, or an MJPEG IP camera stream. Supports Static | Binding."
        },
        streamType: { type: "enum", default: "auto", options: STREAM_TYPES, group: "Source", label: "Stream type" },
        poster: {
            type: "asset", media: "image", default: "", group: "Source", label: "Poster image",
            visibleWhen: (p) => p.streamType !== "mjpeg"
        },
        caption: { type: "string", default: "", group: "Source", label: "Caption / Camera label", placeholder: "e.g. CAM-01 · Line A" },
        controls: { type: "boolean", default: true, group: "Playback", label: "Show controls", visibleWhen: (p) => p.streamType !== "mjpeg" },
        autoplay: { type: "boolean", default: false, group: "Playback", label: "Autoplay", visibleWhen: (p) => p.streamType !== "mjpeg" },
        loop: { type: "boolean", default: false, group: "Playback", label: "Loop", visibleWhen: (p) => p.streamType !== "mjpeg" },
        muted: { type: "boolean", default: true, group: "Playback", label: "Muted", help: "Browsers require Muted for autoplay without a user click.", visibleWhen: (p) => p.streamType !== "mjpeg" },
        fit: { type: "enum", default: "contain", options: FIT_OPTIONS, group: "Appearance", label: "Fit" },
        radius: radiusProp(),
        background: { type: "color", default: "{token:colors.bgSubtle}", group: "Appearance", label: "Background" }
    },
    events: {
        play: { label: "On Play" },
        pause: { label: "On Pause" },
        ended: { label: "On Ended" },
        error: { label: "On Error" }
    },
    actions: {
        play: { label: "Play" },
        pause: { label: "Pause" },
        seek: { label: "Seek to time", params: { time: { type: "number", label: "Time (seconds)", default: 0, min: 0 } } },
        mute: { label: "Set muted", params: { muted: { type: "boolean", label: "Muted", default: true } } },
        reload: { label: "Reload stream" }
    },
    parts: {
        frame: part("Frame", "frame"),
        video: part("Video / Stream", "video"),
        caption: part("Caption", "caption"),
        placeholder: part("Placeholder", "placeholder")
    },
    states: {},
    view: class extends UIElement {
        static styles = [BASE_CSS, VIDEO_CSS];
        static properties = {
            _err: { state: true },
            _bust: { state: true },
            _mutedOverride: { state: true }
        };

        constructor() {
            super();
            this._err = "";
            this._bust = 0;
            this._mutedOverride = null;
        }

        propsChanged(prev) {
            if (!prev || prev.src !== this.p.src || prev.streamType !== this.p.streamType) {
                this._err = "";
            }
            if (!prev || prev.muted !== this.p.muted) {
                this._mutedOverride = null;
            }
        }

        _videoEl() { return this.renderRoot && this.renderRoot.querySelector("video"); }

        play() {
            const v = this._videoEl();
            if (!v) return;
            const p = v.play();
            if (p && typeof p.catch === "function") {
                p.catch((e) => {
                    this._err = (e && e.message) || "Playback failed";
                    this.fire("error", { message: this._err, src: this.p.src });
                });
            }
        }

        pause() {
            const v = this._videoEl();
            if (v) v.pause();
        }

        seek(params) {
            const v = this._videoEl();
            const t = Number(params && params.time);
            if (v && isFinite(t) && t >= 0) v.currentTime = t;
        }

        mute(params) {
            const m = !!(params && params.muted);
            this._mutedOverride = m;
            const v = this._videoEl();
            if (v) v.muted = m;
        }

        reload() {
            this._err = "";
            this._bust++;
            const v = this._videoEl();
            if (v) { try { v.load(); } catch (e) { /* ignore */ } }
        }

        _resolvedSrc() {
            const raw = String(this.p.src || "").trim();
            if (!raw) return "";
            const url = raw.indexOf("{asset:") === 0 ? (assetUrl(raw) || "") : raw;
            if (!url) return "";
            if (!this._bust) return url;
            return url + (url.indexOf("?") === -1 ? "?" : "&") + "_r=" + this._bust;
        }

        _resolvedPoster() {
            const raw = String(this.p.poster || "").trim();
            if (!raw) return "";
            return raw.indexOf("{asset:") === 0 ? (assetUrl(raw) || "") : raw;
        }

        render() {
            const p = this.p;
            const src = this._resolvedSrc();
            const mjpeg = isMjpegUrl(p.src, p.streamType);
            const muted = this._mutedOverride !== null ? this._mutedOverride : !!p.muted;
            const style = `--r:${p.radius || 0}px;--vid-fit:${p.fit || "contain"};--vid-bg:${p.background || "var(--bg-subtle)"};`;

            const captionEl = p.caption ? html`<div class="caption" part="caption">${mjpeg ? html`<span class="live-dot"></span>` : nothing}${p.caption}</div>` : nothing;

            if (!src || this.isEditor) {
                return html`<div class="wrap" part="frame" style=${style}>
                    ${captionEl}
                    <div class="veil" part="placeholder">
                        <span class="ico">${icon("play")}</span>
                        <div class="title">${mjpeg ? "Live CCTV / MJPEG" : "Video Player"}</div>
                        <div class="url">${src || "Set Video / Stream URL in Inspector"}</div>
                    </div>
                </div>`;
            }

            return html`<div class="wrap" part="frame" style=${style}>
                ${captionEl}
                ${mjpeg ? html`
                    <img class="mjpeg" part="video" src=${src} alt=${p.caption || "Live video stream"}
                        @error=${() => { this._err = "Stream unavailable"; this.fire("error", { message: this._err, src: p.src }); }} />
                ` : html`
                    <video part="video" src=${src} poster=${this._resolvedPoster() || nothing}
                        ?controls=${p.controls !== false} ?autoplay=${!!p.autoplay} ?loop=${!!p.loop} .muted=${muted} playsinline
                        @play=${() => { this._err = ""; this.fire("play", { src: p.src }); }}
                        @pause=${() => this.fire("pause", { src: p.src })}
                        @ended=${() => this.fire("ended", { src: p.src })}
                        @error=${() => { this._err = "Unable to load video"; this.fire("error", { message: this._err, src: p.src }); }}></video>
                `}
                ${this._err ? html`<div class="veil error" part="placeholder">
                    <span class="ico">${icon("alert")}</span>
                    <div>${this._err}</div>
                    <div class="url">${p.src}</div>
                </div>` : nothing}
            </div>`;
        }
    }
});
