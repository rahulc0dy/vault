/**
 * A live fragment shader, written the Shadertoy way. Add `editable` to let readers change it.
 *
 *   <shader-canvas height="260" editable>
 *     <script type="x-shader/fragment">
 *       void mainImage(out vec4 color, in vec2 pixel) {
 *         vec2 uv = pixel / iResolution.xy;
 *         color = vec4(uv, 0.5 + 0.5 * sin(iTime), 1.0);
 *       }
 *     </script>
 *   </shader-canvas>
 *
 * Available inputs: iTime (seconds), iResolution (pixels), iMouse (pixels, follows the pointer).
 * It only draws while visible, and holds still for readers who prefer reduced motion.
 */
customElements.define(
  "shader-canvas",
  class ShaderCanvas extends HTMLElement {
    #gl;
    #program;
    #canvas;
    #error;
    #frame = 0;
    #visible = false;
    #mouse = [0, 0];
    #started = performance.now();
    #still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    connectedCallback() {
      if (this.#canvas) return;
      const source = this.#dedent(this.querySelector("script")?.textContent ?? "");

      appendStyle(
        this.tagName,
        html`<style>
          shader-canvas {
            display: block;
            margin-block: 2em;
            border-radius: 18px;
            overflow: clip;
            background: #192827;
          }
          shader-canvas canvas {
            display: block;
            width: 100%;
          }
          shader-canvas textarea {
            display: block;
            box-sizing: border-box;
            width: 100%;
            padding: 18px;
            border: 0;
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
          shader-canvas textarea:focus-visible {
            outline: 2px solid #17e5d2;
            outline-offset: -4px;
          }
          shader-canvas [role="status"] {
            margin: 0;
            padding: 0 18px 14px;
            color: #ffb86c;
            font:
              14px/1.5 "JetBrains Mono",
              monospace;
            white-space: pre-wrap;
          }
          shader-canvas [role="status"]:empty {
            display: none;
          }
        </style>`
      );

      this.#canvas = document.createElement("canvas");
      this.#canvas.style.height = `${this.getAttribute("height") ?? 240}px`;
      this.#canvas.setAttribute("role", "img");
      this.#canvas.setAttribute("aria-label", this.getAttribute("label") ?? "Animated shader");
      this.#error = document.createElement("p");
      this.#error.setAttribute("role", "status");
      this.replaceChildren(this.#canvas, this.#error);

      if (this.hasAttribute("editable")) {
        const area = document.createElement("textarea");
        area.value = source;
        area.rows = source.split("\n").length;
        area.spellcheck = false;
        area.setAttribute("aria-label", "Shader code");
        let timer;
        area.addEventListener("input", () => {
          clearTimeout(timer);
          timer = setTimeout(() => this.#compile(area.value), 250);
        });
        this.#canvas.after(area);
      }

      this.#gl = this.#canvas.getContext("webgl");
      if (!this.#gl) {
        this.#error.textContent = "This browser can’t show the shader because WebGL is turned off.";
        return;
      }
      const gl = this.#gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      this.#canvas.addEventListener("pointermove", (event) => {
        const box = this.#canvas.getBoundingClientRect();
        const scale = this.#canvas.width / box.width;
        this.#mouse = [(event.clientX - box.left) * scale, (box.bottom - event.clientY) * scale];
        if (this.#still) this.#draw();
      });
      new ResizeObserver(() => this.#resize()).observe(this.#canvas);
      new IntersectionObserver(([entry]) => {
        this.#visible = entry.isIntersecting;
        this.#loop();
      }).observe(this);

      this.#compile(source);
    }

    #resize() {
      const scale = Math.min(devicePixelRatio, 2);
      this.#canvas.width = Math.round(this.#canvas.clientWidth * scale);
      this.#canvas.height = Math.round(this.#canvas.clientHeight * scale);
      this.#draw();
    }

    #compile(source) {
      const gl = this.#gl;
      const header = "precision highp float;\nuniform float iTime;\nuniform vec3 iResolution;\nuniform vec4 iMouse;\n";
      const footer = "\nvoid main() { mainImage(gl_FragColor, gl_FragCoord.xy); }";
      const program = gl.createProgram();
      const parts = [
        [gl.VERTEX_SHADER, "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }"],
        [gl.FRAGMENT_SHADER, header + source + footer],
      ];
      for (const [type, code] of parts) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          // Point at the reader's own line numbers. The last working shader keeps running.
          const offset = header.split("\n").length - 1;
          this.#error.textContent = gl
            .getShaderInfoLog(shader)
            .replace(/\0/g, "")
            .trim()
            .replace(/ERROR: \d+:(\d+)/g, (_, line) => `Line ${line - offset}`);
          return;
        }
        gl.attachShader(program, shader);
      }
      gl.bindAttribLocation(program, 0, "p");
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        this.#error.textContent = gl.getProgramInfoLog(program);
        return;
      }
      this.#error.textContent = "";
      this.#program = program;
      this.#draw();
    }

    #draw() {
      const gl = this.#gl;
      if (!this.#program) return;
      gl.viewport(0, 0, this.#canvas.width, this.#canvas.height);
      gl.useProgram(this.#program);
      const at = (name) => gl.getUniformLocation(this.#program, name);
      gl.uniform1f(at("iTime"), this.#still ? 1 : (performance.now() - this.#started) / 1000);
      gl.uniform3f(at("iResolution"), this.#canvas.width, this.#canvas.height, 1);
      gl.uniform4f(at("iMouse"), ...this.#mouse, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    #loop() {
      cancelAnimationFrame(this.#frame);
      if (!this.#visible || this.#still) return;
      this.#draw();
      this.#frame = requestAnimationFrame(() => this.#loop());
    }

    #dedent(text) {
      const lines = text.replace(/^\s*\n|\n\s*$/g, "").split("\n");
      const indent = Math.min(...lines.filter((line) => line.trim()).map((line) => line.match(/^\s*/)[0].length));
      return lines.map((line) => line.slice(Number.isFinite(indent) ? indent : 0)).join("\n");
    }
  }
);
