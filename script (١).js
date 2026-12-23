const imageInput = document.getElementById("imageInput");
const chooseImageBtn = document.getElementById("chooseImageBtn");
const startCameraBtn = document.getElementById("startCameraBtn");
const captureBtn = document.getElementById("captureBtn");
const stopCameraBtn = document.getElementById("stopCameraBtn");
const analyzeBtn = document.getElementById("analyzeBtn");
const clearBtn = document.getElementById("clearBtn");
const cameraPreview = document.getElementById("cameraPreview");
const captureCanvas = document.getElementById("captureCanvas");
const imagePreview = document.getElementById("imagePreview");
const statusEl = document.getElementById("status");
const resultsSection = document.getElementById("results");
const resultList = document.getElementById("resultList");

let selectedBlob = null;
let cameraStream = null;

function setStatus(message, type = "") {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`.trim();
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  cameraPreview.srcObject = null;
  cameraPreview.hidden = true;
  captureBtn.hidden = true;
  stopCameraBtn.hidden = true;
  startCameraBtn.hidden = false;
}

function setSelectedImage(blob) {
  selectedBlob = blob;
  const url = URL.createObjectURL(blob);
  if (imagePreview.dataset.url) URL.revokeObjectURL(imagePreview.dataset.url);
  imagePreview.dataset.url = url;
  imagePreview.src = url;
  imagePreview.hidden = false;
  analyzeBtn.disabled = false;
  clearBtn.disabled = false;
  resultsSection.hidden = true;
  resultList.replaceChildren();
  setStatus("Image ready. Press Analyze image.", "success");
}

chooseImageBtn.addEventListener("click", () => imageInput.click());

imageInput.addEventListener("change", () => {
  const file = imageInput.files && imageInput.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    setStatus("Please choose an image file.", "error");
    return;
  }
  stopCamera();
  convertToJpeg(file).then(setSelectedImage).catch(error => setStatus(error.message, "error"));
});

async function convertToJpeg(file) {
  const image = new Image();
  const objectUrl = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Could not read this image."));
      image.src = objectUrl;
    });

    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser cannot process this image.");
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob) throw new Error("Could not convert the image.");
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

startCameraBtn.addEventListener("click", async () => {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus("Camera access is unavailable. Use a supported browser and a secure connection.", "error");
    return;
  }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false
    });
    cameraPreview.srcObject = cameraStream;
    cameraPreview.hidden = false;
    imagePreview.hidden = true;
    captureBtn.hidden = false;
    stopCameraBtn.hidden = false;
    startCameraBtn.hidden = true;
    await cameraPreview.play();
    setStatus("Camera is ready. Take a photo when you're ready.", "success");
  } catch (error) {
    setStatus(error.name === "NotAllowedError"
      ? "Camera permission was denied. Allow camera access or upload an image."
      : "Could not open the camera. Try uploading an image instead.", "error");
  }
});

captureBtn.addEventListener("click", async () => {
  if (!cameraStream || !cameraPreview.videoWidth) {
    setStatus("Camera is not ready yet.", "error");
    return;
  }
  captureCanvas.width = cameraPreview.videoWidth;
  captureCanvas.height = cameraPreview.videoHeight;
  const context = captureCanvas.getContext("2d");
  context.drawImage(cameraPreview, 0, 0);
  const blob = await new Promise(resolve => captureCanvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!blob) {
    setStatus("Could not capture the photo.", "error");
    return;
  }
  stopCamera();
  setSelectedImage(blob);
});

stopCameraBtn.addEventListener("click", () => {
  stopCamera();
  setStatus("Camera closed.");
});

clearBtn.addEventListener("click", () => {
  stopCamera();
  selectedBlob = null;
  imageInput.value = "";
  if (imagePreview.dataset.url) URL.revokeObjectURL(imagePreview.dataset.url);
  imagePreview.removeAttribute("src");
  delete imagePreview.dataset.url;
  imagePreview.hidden = true;
  analyzeBtn.disabled = true;
  clearBtn.disabled = true;
  resultsSection.hidden = true;
  resultList.replaceChildren();
  setStatus("Choose an image to begin.");
});

analyzeBtn.addEventListener("click", async () => {
  if (!selectedBlob) return;
  analyzeBtn.disabled = true;
  setStatus("Analyzing image… this may take a few seconds.");
  resultsSection.hidden = true;
  try {
    const dataUrl = await blobToDataUrl(selectedBlob);
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: dataUrl })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
    renderResult(payload.result || {});
    resultsSection.hidden = false;
    setStatus("Analysis complete.", "success");
  } catch (error) {
    setStatus(error.message || "Something went wrong. Please try again.", "error");
  } finally {
    analyzeBtn.disabled = !selectedBlob;
  }
});

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not prepare the image."));
    reader.readAsDataURL(blob);
  });
}

function addResult(label, value) {
  if (value === null || value === undefined || value === "") return;
  const item = document.createElement("article");
  item.className = "result-item";
  const heading = document.createElement("h3");
  heading.textContent = label;
  const paragraph = document.createElement("p");
  paragraph.textContent = Array.isArray(value) ? (value.length ? value.join(", ") : "Not identified") : String(value);
  item.append(heading, paragraph);
  resultList.append(item);
}

function renderResult(result) {
  resultList.replaceChildren();
  addResult("Object", result.object_name);
  addResult("Category", result.category);
  addResult("Brand", result.brand);
  addResult("Model", result.model);
  addResult("Colors", result.colors);
  addResult("Material", result.material);
  addResult("Condition", result.condition);
  addResult("Characteristics", result.characteristics);
  addResult("Alternatives", result.alternatives);
  if (typeof result.confidence === "number") {
    addResult("Confidence", `${Math.round(result.confidence * 100)}%`);
  }
  addResult("Uncertainty", result.uncertainty);
  if (!resultList.children.length) addResult("Result", "No usable identification details were returned.");
}

window.addEventListener("beforeunload", () => {
  stopCamera();
  if (imagePreview.dataset.url) URL.revokeObjectURL(imagePreview.dataset.url);
});
