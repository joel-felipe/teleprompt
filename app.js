const STORAGE_KEY = "teleprompt-studio:v1";

const defaultScript = `Voce sabe aquela sensacao de gravar dez vezes e ainda esquecer o melhor trecho?

Hoje eu vou te mostrar uma forma simples de manter o olhar na camera e falar com clareza.

Primeiro: comece com uma frase que prenda atencao.

Segundo: entregue uma ideia por vez, com frases curtas.

Terceiro: termine com uma chamada objetiva para o proximo passo.

Se esse tema te ajuda, salva este video e acompanha os proximos conteudos.`;

const templates = {
  short: `GANCHO
Se voce quer [resultado], pare de comecar seus videos assim.

CONTEXTO
O erro e tentar explicar tudo antes de gerar interesse.

VALOR
Comece pelo problema, mostre uma consequencia real e entregue um passo simples.

FECHAMENTO
Testa isso no seu proximo video e me conta o resultado.`,
  lesson: `Hoje a aula rapida e sobre [tema].

Em uma frase: [ideia central].

Passo 1: entenda o problema real.
Passo 2: aplique uma acao pequena.
Passo 3: revise o resultado e ajuste.

O detalhe importante e: [insight].

No proximo conteudo eu continuo com a parte pratica.`,
  offer: `Se voce quer [transformacao], essa solucao foi pensada para voce.

Ela ajuda a sair de [dor] e chegar em [resultado] com um processo mais simples.

O que voce recebe:
1. [beneficio principal]
2. [beneficio secundario]
3. [prova ou diferencial]

Para dar o proximo passo, [chamada para acao].`
};

const state = {
  cameraStream: null,
  recorder: null,
  chunks: [],
  recordedUrl: "",
  facingMode: "user",
  isRecording: false,
  isPromptPlaying: false,
  lastFrame: 0,
  scrollY: 0,
  speedWpm: 150,
  fontSize: 42,
  countdown: 3,
  promptHeight: 48,
  backdrop: 54,
  mirror: true,
  autoReset: true
};

const els = {
  cameraPreview: document.querySelector("#cameraPreview"),
  emptyCamera: document.querySelector("#emptyCamera"),
  startCameraButton: document.querySelector("#startCameraButton"),
  promptLayer: document.querySelector("#promptLayer"),
  scriptWindow: document.querySelector("#scriptWindow"),
  scriptText: document.querySelector("#scriptText"),
  countdown: document.querySelector("#countdown"),
  recordStatus: document.querySelector("#recordStatus"),
  durationEstimate: document.querySelector("#durationEstimate"),
  settingsToggle: document.querySelector("#settingsToggle"),
  settingsPanel: document.querySelector("#settingsPanel"),
  closeSettingsButton: document.querySelector("#closeSettingsButton"),
  resetButton: document.querySelector("#resetButton"),
  recordButton: document.querySelector("#recordButton"),
  playButton: document.querySelector("#playButton"),
  speedInput: document.querySelector("#speedInput"),
  speedValue: document.querySelector("#speedValue"),
  fontSizeInput: document.querySelector("#fontSizeInput"),
  fontSizeValue: document.querySelector("#fontSizeValue"),
  scriptInput: document.querySelector("#scriptInput"),
  saveScriptButton: document.querySelector("#saveScriptButton"),
  clearScriptButton: document.querySelector("#clearScriptButton"),
  tabs: document.querySelectorAll(".tab"),
  panels: document.querySelectorAll(".panel-section"),
  topicInput: document.querySelector("#topicInput"),
  audienceInput: document.querySelector("#audienceInput"),
  promiseInput: document.querySelector("#promiseInput"),
  ctaInput: document.querySelector("#ctaInput"),
  buildScriptButton: document.querySelector("#buildScriptButton"),
  countdownInput: document.querySelector("#countdownInput"),
  promptHeightInput: document.querySelector("#promptHeightInput"),
  backdropInput: document.querySelector("#backdropInput"),
  mirrorInput: document.querySelector("#mirrorInput"),
  autoResetInput: document.querySelector("#autoResetInput"),
  flipCameraButton: document.querySelector("#flipCameraButton"),
  downloadButton: document.querySelector("#downloadButton"),
  toast: document.querySelector("#toast")
};

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    els.scriptInput.value = defaultScript;
    return;
  }

  try {
    const parsed = JSON.parse(saved);
    els.scriptInput.value = parsed.script || defaultScript;
    state.speedWpm = parsed.speedWpm || state.speedWpm;
    state.fontSize = parsed.fontSize || state.fontSize;
    state.countdown = Number.isFinite(parsed.countdown) ? parsed.countdown : state.countdown;
    state.promptHeight = parsed.promptHeight || state.promptHeight;
    state.backdrop = parsed.backdrop || state.backdrop;
    state.mirror = parsed.mirror !== false;
    state.autoReset = parsed.autoReset !== false;
  } catch {
    els.scriptInput.value = defaultScript;
  }
}

function saveState(showMessage = false) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      script: els.scriptInput.value,
      speedWpm: state.speedWpm,
      fontSize: state.fontSize,
      countdown: state.countdown,
      promptHeight: state.promptHeight,
      backdrop: state.backdrop,
      mirror: state.mirror,
      autoReset: state.autoReset
    })
  );

  if (showMessage) showToast("Salvo");
}

function syncControls() {
  els.speedInput.value = state.speedWpm;
  els.speedValue.textContent = `${state.speedWpm} ppm`;
  els.fontSizeInput.value = state.fontSize;
  els.fontSizeValue.textContent = `${state.fontSize} px`;
  els.countdownInput.value = String(state.countdown);
  els.promptHeightInput.value = state.promptHeight;
  els.backdropInput.value = state.backdrop;
  els.mirrorInput.checked = state.mirror;
  els.autoResetInput.checked = state.autoReset;

  els.scriptText.style.fontSize = `${state.fontSize}px`;
  els.scriptWindow.style.height = `${state.promptHeight}svh`;
  els.scriptWindow.style.background = `rgba(0, 0, 0, ${state.backdrop / 100})`;
  els.cameraPreview.classList.toggle("is-mirrored", state.mirror && state.facingMode === "user");
  updateScript();
}

function updateScript() {
  const text = els.scriptInput.value.trim() || defaultScript;
  els.scriptText.textContent = text;
  updateEstimate();
  requestAnimationFrame(clampScroll);
}

function updateEstimate() {
  const words = (els.scriptInput.value.trim().match(/\S+/g) || []).length;
  const seconds = Math.max(1, Math.round((words / state.speedWpm) * 60));
  els.durationEstimate.textContent = formatDuration(seconds);
}

function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast("Camera indisponivel neste navegador");
    return;
  }

  stopCamera();

  try {
    state.cameraStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: state.facingMode,
        width: { ideal: 1080 },
        height: { ideal: 1920 }
      },
      audio: {
        echoCancellation: true,
        noiseSuppression: true
      }
    });

    els.cameraPreview.srcObject = state.cameraStream;
    await els.cameraPreview.play();
    els.emptyCamera.classList.add("is-hidden");
    els.recordStatus.textContent = "Camera";
    syncControls();
  } catch (error) {
    const message = error?.name === "NotAllowedError"
      ? "Permita camera e microfone"
      : "Nao consegui abrir a camera";
    showToast(message);
  }
}

function stopCamera() {
  if (!state.cameraStream) return;
  state.cameraStream.getTracks().forEach((track) => track.stop());
  state.cameraStream = null;
  els.cameraPreview.srcObject = null;
}

function getMimeType() {
  const types = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4"
  ];

  return types.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

async function startRecordingFlow() {
  if (state.isRecording) {
    stopRecording();
    return;
  }

  if (!state.cameraStream) {
    await startCamera();
  }

  if (!state.cameraStream) return;

  if (!window.MediaRecorder) {
    showToast("Use gravacao de tela neste navegador");
    return;
  }

  if (state.autoReset) resetPrompt();

  await runCountdown();
  if (startRecording()) playPrompt();
}

function startRecording() {
  state.chunks = [];
  const mimeType = getMimeType();
  const options = mimeType ? { mimeType } : undefined;

  try {
    state.recorder = new MediaRecorder(state.cameraStream, options);
  } catch {
    showToast("Gravacao nao suportada");
    return false;
  }

  state.recorder.addEventListener("dataavailable", (event) => {
    if (event.data?.size) state.chunks.push(event.data);
  });

  state.recorder.addEventListener("stop", () => {
    const blob = new Blob(state.chunks, { type: state.recorder.mimeType || "video/webm" });
    if (state.recordedUrl) URL.revokeObjectURL(state.recordedUrl);
    state.recordedUrl = URL.createObjectURL(blob);
    els.downloadButton.disabled = false;
    els.downloadButton.dataset.url = state.recordedUrl;
    els.downloadButton.dataset.type = blob.type;
    showToast("Video pronto");
  });

  state.recorder.start(250);
  state.isRecording = true;
  els.recordButton.textContent = "Parar";
  els.recordButton.classList.add("is-recording");
  els.recordStatus.textContent = "Gravando";
  els.recordStatus.classList.add("is-recording");
  return true;
}

function stopRecording() {
  if (state.recorder && state.recorder.state !== "inactive") {
    state.recorder.stop();
  }

  state.isRecording = false;
  pausePrompt();
  els.recordButton.textContent = "Gravar";
  els.recordButton.classList.remove("is-recording");
  els.recordStatus.textContent = "Pronto";
  els.recordStatus.classList.remove("is-recording");
}

function playPrompt() {
  if (state.isPromptPlaying) {
    pausePrompt();
    return;
  }

  state.isPromptPlaying = true;
  state.lastFrame = performance.now();
  els.playButton.textContent = "Pausar";
  requestAnimationFrame(tickPrompt);
}

function pausePrompt() {
  state.isPromptPlaying = false;
  els.playButton.textContent = "Ler";
}

function resetPrompt() {
  state.scrollY = 0;
  state.lastFrame = performance.now();
  applyScroll();
}

function tickPrompt(now) {
  if (!state.isPromptPlaying) return;

  const elapsed = Math.min((now - state.lastFrame) / 1000, 0.08);
  state.lastFrame = now;
  const distance = getMaxScroll();
  const words = Math.max(1, (els.scriptInput.value.trim().match(/\S+/g) || []).length);
  const duration = Math.max(10, (words / state.speedWpm) * 60);
  const pixelsPerSecond = distance / duration;

  state.scrollY += pixelsPerSecond * elapsed;

  if (state.scrollY >= distance) {
    state.scrollY = distance;
    pausePrompt();
  }

  applyScroll();
  requestAnimationFrame(tickPrompt);
}

function getMaxScroll() {
  return Math.max(0, els.scriptText.scrollHeight - els.scriptWindow.clientHeight + 28);
}

function clampScroll() {
  state.scrollY = Math.min(state.scrollY, getMaxScroll());
  applyScroll();
}

function applyScroll() {
  els.scriptText.style.transform = `translateY(${-state.scrollY}px)`;
}

function runCountdown() {
  return new Promise((resolve) => {
    const total = state.countdown;
    if (!total) {
      resolve();
      return;
    }

    let current = total;
    els.countdown.textContent = current;
    els.countdown.classList.add("is-visible");

    const interval = window.setInterval(() => {
      current -= 1;
      if (current <= 0) {
        window.clearInterval(interval);
        els.countdown.classList.remove("is-visible");
        els.countdown.textContent = "";
        resolve();
        return;
      }
      els.countdown.textContent = current;
    }, 1000);
  });
}

function switchTab(tabId) {
  els.tabs.forEach((tab) => {
    const active = tab.id === tabId;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  });

  const panelId = tabId.replace("Tab", "Panel");
  els.panels.forEach((panel) => {
    panel.classList.toggle("is-active", panel.id === panelId);
  });
}

function buildScript() {
  const topic = cleanValue(els.topicInput.value, "esse tema");
  const audience = cleanValue(els.audienceInput.value, "quem quer melhorar");
  const promise = cleanValue(els.promiseInput.value, "ter mais clareza e consistencia");
  const cta = cleanValue(els.ctaInput.value, "comenta aqui que eu te mando o proximo passo");

  els.scriptInput.value = `Se voce e ${audience}, presta atencao nisso.

O tema e ${topic}, mas o ponto principal e simples: voce nao precisa complicar para ${promise}.

Comece olhando para o problema real.

Depois, escolha uma acao pequena que voce consegue repetir hoje.

Quando repetir isso por alguns dias, voce passa a gravar, publicar e melhorar com muito menos atrito.

Entao faz assim: grava este primeiro video com calma, usa frases curtas e termina com uma acao clara.

${cta}.`;

  updateScript();
  saveState(true);
  switchTab("scriptTab");
}

function cleanValue(value, fallback) {
  return value.trim().replace(/\s+/g, " ") || fallback;
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    els.toast.classList.remove("is-visible");
  }, 2300);
}

function downloadRecording() {
  if (!state.recordedUrl) return;

  const type = els.downloadButton.dataset.type || "video/webm";
  const extension = type.includes("mp4") ? "mp4" : "webm";
  const link = document.createElement("a");
  link.href = state.recordedUrl;
  link.download = `teleprompt-studio-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.${extension}`;
  document.body.append(link);
  link.click();
  link.remove();
}

async function flipCamera() {
  state.facingMode = state.facingMode === "user" ? "environment" : "user";
  await startCamera();
  saveState();
}

function bindEvents() {
  els.startCameraButton.addEventListener("click", startCamera);
  els.settingsToggle.addEventListener("click", () => els.settingsPanel.classList.add("is-open"));
  els.closeSettingsButton.addEventListener("click", () => els.settingsPanel.classList.remove("is-open"));
  els.recordButton.addEventListener("click", startRecordingFlow);
  els.playButton.addEventListener("click", playPrompt);
  els.resetButton.addEventListener("click", resetPrompt);
  els.saveScriptButton.addEventListener("click", () => saveState(true));
  els.clearScriptButton.addEventListener("click", () => {
    els.scriptInput.value = "";
    updateScript();
    saveState(true);
  });

  els.scriptInput.addEventListener("input", () => {
    updateScript();
    saveState();
  });

  els.speedInput.addEventListener("input", () => {
    state.speedWpm = Number(els.speedInput.value);
    syncControls();
    saveState();
  });

  els.fontSizeInput.addEventListener("input", () => {
    state.fontSize = Number(els.fontSizeInput.value);
    syncControls();
    saveState();
  });

  els.countdownInput.addEventListener("change", () => {
    state.countdown = Number(els.countdownInput.value);
    saveState();
  });

  els.promptHeightInput.addEventListener("input", () => {
    state.promptHeight = Number(els.promptHeightInput.value);
    syncControls();
    saveState();
  });

  els.backdropInput.addEventListener("input", () => {
    state.backdrop = Number(els.backdropInput.value);
    syncControls();
    saveState();
  });

  els.mirrorInput.addEventListener("change", () => {
    state.mirror = els.mirrorInput.checked;
    syncControls();
    saveState();
  });

  els.autoResetInput.addEventListener("change", () => {
    state.autoReset = els.autoResetInput.checked;
    saveState();
  });

  els.flipCameraButton.addEventListener("click", flipCamera);
  els.downloadButton.addEventListener("click", downloadRecording);
  els.buildScriptButton.addEventListener("click", buildScript);

  document.querySelectorAll("[data-template]").forEach((button) => {
    button.addEventListener("click", () => {
      els.scriptInput.value = templates[button.dataset.template];
      updateScript();
      saveState(true);
    });
  });

  els.tabs.forEach((tab) => tab.addEventListener("click", () => switchTab(tab.id)));

  window.addEventListener("resize", clampScroll);
  window.addEventListener("beforeunload", () => {
    if (state.recordedUrl) URL.revokeObjectURL(state.recordedUrl);
    stopCamera();
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

loadState();
bindEvents();
syncControls();
registerServiceWorker();
