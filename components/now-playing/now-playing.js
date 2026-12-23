/**
 * Goes through favourite albums: every few seconds the next cover and song. The cover fills the
 * tile and opens the album on Spotify. The player lies over its bottom edge and makes no sound.
 *
 * To change the albums, edit this list. `id` is the end of the album's link on Spotify. `cover` is
 * the end of "thumbnail_url" at https://open.spotify.com/oembed?url=<album link>. The covers are
 * loaded from Spotify, so none are stored here.
 */
const ARTIST = "Linkin Park";

const ALBUMS = [
  {
    name: "Hybrid Theory",
    id: "6hPkbAV3ZXpGZBGUvL6jVM",
    cover: "ab67616d00001e02e2f039481babe23658fc719a",
    songs: ["In the End", "Papercut", "One Step Closer", "Crawling"],
  },
  {
    name: "Meteora",
    id: "4Gfnly5CzMJQqkUFfoHaP3",
    cover: "ab67616d00001e025f1f51d14e8bea89484ecd1b",
    songs: ["Numb", "Faint", "Somewhere I Belong", "Breaking the Habit"],
  },
  {
    name: "Minutes to Midnight",
    id: "2tlTBLz2w52rpGCLBGyGw6",
    cover: "ab67616d00001e026e996745f2c7b8036abef213",
    songs: ["What I’ve Done", "Bleed It Out", "Shadow of the Day", "Given Up"],
  },
  {
    name: "A Thousand Suns",
    id: "5uvXx5ZQswNRFCdHR521YZ",
    cover: "ab67616d00001e0259211e56a493ac4509457bab",
    songs: ["Waiting for the End", "The Catalyst", "Burning in the Skies", "Iridescent"],
  },
  {
    name: "Living Things",
    id: "4XHIjbhjRmqWlosjj5rqSI",
    cover: "ab67616d00001e02987fb4c5ec8790e9f637a4a4",
    songs: ["Burn It Down", "Castle of Glass", "Lost in the Echo", "In My Remains"],
  },
];

const SECONDS_PER_SONG = 6;

/** One song from every album, then the next song from every album, so the cover changes each time. */
const QUEUE = Array.from({ length: Math.max(...ALBUMS.map((album) => album.songs.length)) }, (_, round) =>
  ALBUMS.filter((album) => album.songs[round]).map((album) => ({ ...album, song: album.songs[round] }))
).flat();

const ICONS = {
  play: "M1 0h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1z",
  pause: "M0 0h2v7h-2zM4 0h2v7h-2z",
};

customElements.define(
  "now-playing",
  class NowPlaying extends HTMLElement {
    #at = Math.floor(Math.random() * QUEUE.length);
    #playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    #visible = false;
    #progress;

    connectedCallback() {
      if (this.#progress) return;

      appendStyle(
        this.tagName,
        html`<style>
          /* Square like a cover, and reaching over the padding of the tile it sits in */
          now-playing {
            position: relative;
            flex: 1 0 auto;
            align-self: stretch;
            aspect-ratio: 1;
            margin: -1rem;
            font:
              12px/1.2 Iosevka,
              "Space Mono",
              monospace;
            text-align: left;
            text-rendering: geometricPrecision;
          }
          now-playing a {
            position: absolute;
            inset: 0;
            margin: 0;
            background: linear-gradient(135deg, #4d706e, #0b2021);
          }
          now-playing img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            image-rendering: auto;
          }
          now-playing img[hidden] {
            display: none;
          }
          /* Dark enough behind the text for white covers, and clicks go through to the cover */
          now-playing .player {
            position: absolute;
            inset: auto 0 0;
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            gap: 0 8px;
            align-items: end;
            padding: 36px 12px 12px;
            background: linear-gradient(to top, rgb(4 13 14 / 0.92) 35%, rgb(4 13 14 / 0.72) 65%, transparent);
            pointer-events: none;
          }
          now-playing .song {
            color: #ffffff;
            font-size: min(15px, 4vw);
            text-wrap: balance;
          }
          now-playing .artist {
            grid-row: 2;
            color: #b9ddda;
          }
          now-playing button {
            grid-area: 1 / 2 / span 2;
            display: grid;
            place-items: center;
            width: 28px;
            height: 28px;
            padding: 0;
            border: 0;
            border-radius: 50%;
            background: #b9ddda;
            cursor: pointer;
            pointer-events: auto;
          }
          now-playing button:hover {
            background: #ffffff;
          }
          now-playing svg {
            width: 10px;
            fill: #040d0e;
          }
          now-playing :focus-visible {
            outline: 3px solid #17e5d2;
            outline-offset: -3px;
          }
          now-playing button:focus-visible {
            outline-offset: 2px;
          }
          now-playing .bar {
            position: absolute;
            inset: auto 0 0;
            height: 4px;
            background: rgb(185 221 218 / 0.25);
          }
          now-playing .bar div {
            height: 100%;
            background: #17e5d2;
            transform: scaleX(0);
            transform-origin: left;
          }
        </style>`
      );

      this.innerHTML = html`
        <a target="_blank" rel="noopener"><img alt="" referrerpolicy="no-referrer" /></a>
        <div class="player">
          <strong class="song"></strong>
          <span class="artist">${ARTIST}</span>
          <button type="button">
            <svg viewBox="0 0 6 7" aria-hidden="true"><path /></svg>
          </button>
          <div class="bar"><div></div></div>
        </div>
      `;

      // If Spotify can't be reached, the plain background stays instead of a broken picture.
      const image = this.querySelector("img");
      image.addEventListener("load", () => (image.hidden = false));
      image.addEventListener("error", () => (image.hidden = true));

      this.querySelector("button").addEventListener("click", () => {
        this.#playing = !this.#playing;
        this.#update();
      });

      // The progress bar is also the clock: once it is full, the next song starts.
      this.#progress = this.querySelector(".bar div").animate(
        { transform: ["scaleX(0)", "scaleX(1)"] },
        SECONDS_PER_SONG * 1000
      );
      this.#progress.addEventListener("finish", () => {
        this.#at = (this.#at + 1) % QUEUE.length;
        this.#show();
        this.#update();
      });

      new IntersectionObserver(([entry]) => {
        this.#visible = entry.isIntersecting;
        this.#update();
      }).observe(this);

      this.#show();
      this.#update();
    }

    #show() {
      const { name, id, cover, song } = QUEUE[this.#at];
      const link = this.querySelector("a");
      link.href = `https://open.spotify.com/album/${id}`;
      link.title = `${name} on Spotify`;
      link.setAttribute("aria-label", `${name} by ${ARTIST} on Spotify`);
      this.querySelector("img").src = this.#url(cover);
      this.querySelector(".song").textContent = song;

      // Have the next cover ready, so it appears at once.
      const next = new Image();
      next.referrerPolicy = "no-referrer";
      next.src = this.#url(QUEUE[(this.#at + 1) % QUEUE.length].cover);
    }

    #url = (cover) => `https://i.scdn.co/image/${cover}`;

    #update() {
      if (this.#playing && this.#visible) this.#progress.play();
      else this.#progress.pause();
      this.querySelector("button").setAttribute("aria-label", this.#playing ? "Pause" : "Play");
      this.querySelector("path").setAttribute("d", this.#playing ? ICONS.pause : ICONS.play);
    }
  }
);
