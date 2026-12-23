/**
 * A card that links to a project page. The homepage cards are written by tools/build.mjs.
 *
 *   <project-card href="/projects/avs-peg/" image="/projects/avs-peg/thumbnail.webp" title="AVS"></project-card>
 */
customElements.define(
  "project-card",
  class extends HTMLElement {
    connectedCallback() {
      const title = this.getAttribute("title");
      const image = this.getAttribute("image");
      // Keep the browser from showing the title as a tooltip over the whole card.
      this.removeAttribute("title");
      this.innerHTML = html`
        <a href="${this.getAttribute("href")}">
          <img
            class="${image.endsWith(".svg") ? "drawing" : ""}"
            src="${image}"
            alt=""
            loading="lazy"
            decoding="async"
          />
          <h4>${title}</h4>
        </a>
      `;
    }
  }
);
