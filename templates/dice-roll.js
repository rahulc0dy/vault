/**
 * A component that lives next to the page that uses it. Copy it as a starting point.
 *
 *   <dice-roll component="./dice-roll.js" sides="6"></dice-roll>
 *
 * `this` is the tag on the page: read its attributes, fill it, listen for clicks. `html` escapes
 * whatever you put into it, and `appendStyle` adds the CSS once, even with several tags on a page.
 * Keep `<style>` right after the backtick, or the first CSS rule is lost.
 */
customElements.define(
  "dice-roll",
  class DiceRoll extends HTMLElement {
    connectedCallback() {
      appendStyle(
        this.tagName,
        html`<style>
          dice-roll {
            display: flex;
            align-items: center;
            gap: 1rem;
            margin-block: 2em;
          }
          dice-roll button {
            padding: 0.6em 1.2em;
            border: 2px solid #b9ddda;
            border-radius: 5rem;
            background: none;
            color: #b9ddda;
            font:
              bold 1rem Iosevka,
              "Space Mono",
              monospace;
            cursor: pointer;
          }
          dice-roll output {
            color: #17e5d2;
            font:
              bold 2rem Iosevka,
              "Space Mono",
              monospace;
          }
        </style>`
      );

      const sides = Number(this.getAttribute("sides") ?? 6);
      this.innerHTML = html`<button type="button">Roll a die with ${sides} sides</button><output></output>`;

      const result = this.querySelector("output");
      this.querySelector("button").addEventListener("click", () => {
        result.textContent = 1 + Math.floor(Math.random() * sides);
      });
    }
  }
);
