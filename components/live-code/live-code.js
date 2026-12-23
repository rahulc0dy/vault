/**
 * A small playground readers can edit. The result updates as they type.
 *
 *   <live-code height="220">
 *     <script type="text/plain" data-lang="html"><button>Click me</button></script>
 *     <script type="text/plain" data-lang="css">button { color: teal }</script>
 *     <script type="text/plain" data-lang="js">document.querySelector("button").onclick = () => alert("hi")</script>
 *   </live-code>
 *
 * Use any of html, css and js. The code runs in a sandboxed frame, so it can't reach the page.
 * `height` is the height of the result in pixels, `title` describes it for screen readers.
 */
customElements.define(
  "live-code",
  class LiveCode extends HTMLElement {
    connectedCallback() {
      if (this.querySelector("iframe")) return;
      const sources = [...this.querySelectorAll("script[data-lang]")];
      const names = { html: "HTML", css: "CSS", js: "JavaScript" };

      appendStyle(
        this.tagName,
        html`<style>
          live-code {
            display: block;
            margin-block: 2em;
            border-radius: 18px;
            overflow: clip;
            background: #192827;
          }
          live-code label {
            display: block;
            padding: 12px 18px 0;
            color: #9fc4c1;
            font:
              bold 14px Iosevka,
              "Space Mono",
              monospace;
          }
          live-code textarea {
            display: block;
            box-sizing: border-box;
            width: 100%;
            margin-top: 6px;
            padding: 0 0 12px;
            border: 0;
            border-bottom: 1px solid rgba(185, 221, 218, 0.15);
            background: none;
            color: #f8f8f2;
            font:
              15px/1.6 "JetBrains Mono",
              monospace;
            resize: vertical;
            field-sizing: content;
            white-space: pre;
            overflow-x: auto;
          }
          live-code textarea:focus-visible {
            outline: 2px solid #17e5d2;
            outline-offset: 4px;
            border-radius: 2px;
          }
          live-code iframe {
            display: block;
            width: 100%;
            border: 0;
            background: #0b2021;
          }
          live-code button {
            margin: 10px 18px;
            padding: 0.3em 0.9em;
            border: 2px solid rgba(185, 221, 218, 0.3);
            border-radius: 5rem;
            background: none;
            color: #b9ddda;
            font:
              bold 14px Iosevka,
              "Space Mono",
              monospace;
            cursor: pointer;
          }
        </style>`
      );

      const editors = sources.map((source) => {
        const lang = source.dataset.lang;
        const text = this.#dedent(source.textContent);
        const label = document.createElement("label");
        const area = document.createElement("textarea");
        area.value = text;
        area.rows = text.split("\n").length;
        area.spellcheck = false;
        area.addEventListener("input", () => this.#schedule(editors, frame));
        label.append(names[lang] ?? lang, area);
        return { lang, text, label, area };
      });

      const frame = document.createElement("iframe");
      frame.title = this.getAttribute("title") ?? "Result";
      frame.setAttribute("sandbox", "allow-scripts");
      frame.height = this.getAttribute("height") ?? "200";

      const reset = document.createElement("button");
      reset.type = "button";
      reset.textContent = "Reset";
      reset.addEventListener("click", () => {
        editors.forEach((editor) => (editor.area.value = editor.text));
        this.#run(editors, frame);
      });

      this.replaceChildren(...editors.map((editor) => editor.label), frame, reset);
      this.#run(editors, frame);
    }

    #timer;

    #schedule(editors, frame) {
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => this.#run(editors, frame), 300);
    }

    #run(editors, frame) {
      const get = (lang) => editors.find((editor) => editor.lang === lang)?.area.value ?? "";
      const script = (code) => `<script>${code.replace(/<\/script/gi, "<\\/script")}<\/script>`;
      // Runs inside the frame: tells readers what went wrong instead of leaving them with nothing.
      const showErrors = `addEventListener("error", (event) => {
        const note = document.createElement("pre");
        note.style = "color: #ffb86c; white-space: pre-wrap";
        note.textContent = event.message.replace("Uncaught ", "");
        document.body.append(note);
      });`;
      frame.srcdoc = [
        '<!doctype html><meta charset="utf-8">',
        `<style>:root { color-scheme: dark } body { margin: 18px; font-family: system-ui, sans-serif } ${get("css")}</style>`,
        script(showErrors),
        get("html"),
        script(get("js")),
      ].join("\n");
    }

    #dedent(text) {
      const lines = text.replace(/^\s*\n|\n\s*$/g, "").split("\n");
      const indent = Math.min(...lines.filter((line) => line.trim()).map((line) => line.match(/^\s*/)[0].length));
      return lines.map((line) => line.slice(Number.isFinite(indent) ? indent : 0)).join("\n");
    }
  }
);
