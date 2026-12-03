const canvas = document.getElementById("dotCanvas");
const ctx = canvas.getContext("2d");
const viewport = document.getElementById("canvasViewport");

const colorInput = document.getElementById("colorInput");
const widthInput = document.getElementById("widthInput");
const heightInput = document.getElementById("heightInput");
const resizeBtn = document.getElementById("resizeBtn");
const zoomInput = document.getElementById("zoomInput");
const zoomValue = document.getElementById("zoomValue");
const undoBtn = document.getElementById("undoBtn");
const redoBtn = document.getElementById("redoBtn");
const status = document.getElementById("status");
const coordinateTitle = document.getElementById("coordinateTitle");
const coordinateCount = document.getElementById("coordinateCount");
const coordinateOutput = document.getElementById("coordinateOutput");
const copyCoordinatesBtn = document.getElementById("copyCoordinatesBtn");
const colorInput2 = document.getElementById("colorInput2");
const useColor2Checkbox = document.getElementById("useColor2");

let width = 16;
let height = 16;
let cellSize = 22;
let pixels = Array(width * height).fill("#000000");

let currentTool = "pen";
let isDrawing = false;
let startSnapshot = null;
let lastCell = null;
let rectStart = null;
let rectEnd = null;

let undoStack = [];
let redoStack = [];
let drawnCoordinates = new Set();
const MAX_HISTORY = 60;

const toolMessages = {
pen: "ペン：タップまたはドラッグで点を描画",
fill: "塗りつぶし：タップした点と同じ色の範囲を塗りつぶす",
rect: "四角形：始点から終点までドラッグして塗りつぶす"
};

function getSnapshot() {
return {
width,
height,
pixels: [...pixels]
};
}

function restoreSnapshot(snapshot) {
width = snapshot.width;
height = snapshot.height;
pixels = [...snapshot.pixels];

widthInput.value = width;
heightInput.value = height;

render();
updateHistoryButtons();
}

function saveHistory(snapshot) {
undoStack.push(snapshot);

if (undoStack.length > MAX_HISTORY) {
undoStack.shift();
}

redoStack = [];
updateHistoryButtons();
}

function hasChanged(snapshot) {
if (width !== snapshot.width || height !== snapshot.height) {
return true;
}

return pixels.some((pixel, index) => pixel !== snapshot.pixels[index]);
}

function updateHistoryButtons() {
undoBtn.disabled = undoStack.length === 0;
redoBtn.disabled = redoStack.length === 0;
}

function undo() {
if (undoStack.length === 0) return;

redoStack.push(getSnapshot());
restoreSnapshot(undoStack.pop());
status.textContent = "ひとつ前の状態に戻しました";
}

function redo() {
if (redoStack.length === 0) return;

undoStack.push(getSnapshot());
restoreSnapshot(redoStack.pop());
status.textContent = "操作をやり直しました";
}

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);

function indexOf(x, y) {
return y * width + x;
}
function showCoordinates(coordinates, title) {
    const sorted = [...coordinates]
        .map(value => {
            const [x, y] = value.split(",").map(Number);
            return { x, y };
        })
        .sort((a, b) => a.y - b.y || a.x - b.x);
    const coordinateTexts = sorted.map(
        point => `(${point.x}, ${point.y})`
    );
    const lines = [];
    for (let i = 0; i < coordinateTexts.length; i += 8) {
        lines.push(
            coordinateTexts.slice(i, i + 8).join("  ")
        );
    }
    coordinateTitle.textContent = title;
    coordinateCount.textContent = `${sorted.length}点`;
    coordinateOutput.value = lines.join("\n");
}

function getColor() {
    return useColor2Checkbox.checked
        ? colorInput2.value
        : colorInput.value;
}

function render() {
const dpr = window.devicePixelRatio || 1;
const displayWidth = width * cellSize;
const displayHeight = height * cellSize;

canvas.style.width = `${displayWidth}px`;
canvas.style.height = `${displayHeight}px`;

canvas.width = Math.round(displayWidth * dpr);
canvas.height = Math.round(displayHeight * dpr);

ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

ctx.fillStyle = "#111820";
ctx.fillRect(0, 0, displayWidth, displayHeight);

for (let y = 0; y < height; y++) {
for (let x = 0; x < width; x++) {
const index = indexOf(x, y);
let color = pixels[index];

if (rectStart && rectEnd && currentTool === "rect") {
const minX = Math.min(rectStart.x, rectEnd.x);
const maxX = Math.max(rectStart.x, rectEnd.x);
const minY = Math.min(rectStart.y, rectEnd.y);
const maxY = Math.max(rectStart.y, rectEnd.y);

if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
color = getColor();
}
}

const cx = x * cellSize + cellSize / 2;
const cy = y * cellSize + cellSize / 2;
const radius = Math.max(1, cellSize * 0.36);

ctx.beginPath();
ctx.arc(cx, cy, radius, 0, Math.PI * 2);
ctx.fillStyle = color || "#303b47";
ctx.fill();

ctx.strokeStyle = "#111820";
ctx.lineWidth = Math.max(1, cellSize * 0.06);
ctx.stroke();
}
}
}

function getCell(event) {
const rect = canvas.getBoundingClientRect();

const x = Math.floor((event.clientX - rect.left) / rect.width * width);
const y = Math.floor((event.clientY - rect.top) / rect.height * height);

if (x < 0 || x >= width || y < 0 || y >= height) {
return null;
}

return { x, y };
}

function setPixel(x, y, color = getColor()) {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    pixels[indexOf(x, y)] = color;
    if (isDrawing) {
        drawnCoordinates.add(`${x},${y}`);
    }
}

function drawLine(from, to) {
let x0 = from.x;
let y0 = from.y;
const x1 = to.x;
const y1 = to.y;

const dx = Math.abs(x1 - x0);
const dy = Math.abs(y1 - y0);
const sx = x0 < x1 ? 1 : -1;
const sy = y0 < y1 ? 1 : -1;

let error = dx - dy;

while (true) {
setPixel(x0, y0);

if (x0 === x1 && y0 === y1) break;

const e2 = error * 2;

if (e2 > -dy) {
error -= dy;
x0 += sx;
}

if (e2 < dx) {
error += dx;
y0 += sy;
}
}
}

function floodFill(startX, startY) {
    const newColor = getColor();
    const startIndex = indexOf(startX, startY);
    const targetColor = pixels[startIndex];
    if (targetColor === newColor) {
        showCoordinates([], "塗りつぶし（変更なし）");
        return;
    }
    const before = getSnapshot();
    const stack = [[startX, startY]];
    const filledCoordinates = [];
    while (stack.length > 0) {
        const [x, y] = stack.pop();
        if (x < 0 || x >= width || y < 0 || y >= height) {
            continue;
        }
        const index = indexOf(x, y);
        if (pixels[index] !== targetColor) {
            continue;
        }
        pixels[index] = newColor;
        filledCoordinates.push(`${x},${y}`);
        stack.push(
            [x + 1, y],
            [x - 1, y],
            [x, y + 1],
            [x, y - 1]
        );
    }
    if (hasChanged(before)) {
        saveHistory(before);
        render();
    }
    showCoordinates(
        filledCoordinates,
        "塗りつぶしで塗った座標"
    );
}

function drawRectangle(from, to) {
const minX = Math.min(from.x, to.x);
const maxX = Math.max(from.x, to.x);
const minY = Math.min(from.y, to.y);
const maxY = Math.max(from.y, to.y);

for (let y = minY; y <= maxY; y++) {
for (let x = minX; x <= maxX; x++) {
setPixel(x, y);
}
}
}

function finishDrawing() {
    if (!isDrawing) return;
    if (currentTool === "rect" && rectStart && rectEnd) {
        drawRectangle(rectStart, rectEnd);
    }
    if (drawnCoordinates.size > 0) {
        const title = currentTool === "rect"
            ? "四角形で塗った座標"
            : "ペンで描いた座標";

        showCoordinates([...drawnCoordinates], title);
    }
    if (startSnapshot && hasChanged(startSnapshot)) {
        saveHistory(startSnapshot);
    }
    isDrawing = false;
    startSnapshot = null;
    lastCell = null;
    rectStart = null;
    rectEnd = null;
    drawnCoordinates.clear();
    render();
}

canvas.addEventListener("pointerdown", event => {
if (event.button !== 0) return;

const cell = getCell(event);
if (!cell) return;

event.preventDefault();

if (currentTool === "fill") {
floodFill(cell.x, cell.y);
return;
}

isDrawing = true;
startSnapshot = getSnapshot();
lastCell = cell;
drawnCoordinates.clear();

canvas.setPointerCapture(event.pointerId);

if (currentTool === "pen") {
setPixel(cell.x, cell.y);
render();
}

if (currentTool === "rect") {
rectStart = cell;
rectEnd = cell;
render();
}
});

canvas.addEventListener("pointermove", event => {
if (!isDrawing) return;

event.preventDefault();

const cell = getCell(event);
if (!cell) return;

if (currentTool === "pen") {
if (lastCell) {
drawLine(lastCell, cell);
}

lastCell = cell;
render();
}

if (currentTool === "rect") {
rectEnd = cell;
render();
}
});

canvas.addEventListener("pointerup", finishDrawing);
canvas.addEventListener("pointercancel", finishDrawing);

document.querySelectorAll(".tool").forEach(button => {
button.addEventListener("click", () => {
if (isDrawing) finishDrawing();

document.querySelectorAll(".tool").forEach(item => {
item.classList.remove("active");
});

button.classList.add("active");
currentTool = button.dataset.tool;
status.textContent = toolMessages[currentTool];

render();
});
});

resizeBtn.addEventListener("click", () => {
const newWidth = Number.parseInt(widthInput.value, 10);
const newHeight = Number.parseInt(heightInput.value, 10);

if (
!Number.isInteger(newWidth) ||
!Number.isInteger(newHeight) ||
newWidth < 1 ||
newHeight < 1 ||
newWidth > 256 ||
newHeight > 256 ||
newWidth * newHeight > 32768
) {
status.textContent = "サイズは幅・高さ1～256、合計32768ドット以内にしてください";
return;
}

if (newWidth === width && newHeight === height) {
status.textContent = "サイズは変更されていません";
return;
}

const before = getSnapshot();
const newPixels = Array(newWidth * newHeight).fill("#000000");

for (let y = 0; y < Math.min(height, newHeight); y++) {
for (let x = 0; x < Math.min(width, newWidth); x++) {
newPixels[y * newWidth + x] = pixels[indexOf(x, y)];
}
}

width = newWidth;
height = newHeight;
pixels = newPixels;

saveHistory(before);
render();

status.textContent = `${width} × ${height} ドットに変更しました`;
});

zoomInput.addEventListener("input", () => {
cellSize = Number(zoomInput.value);
zoomValue.textContent = `${cellSize}px`;
render();
});

widthInput.addEventListener("keydown", event => {
if (event.key === "Enter") resizeBtn.click();
});

heightInput.addEventListener("keydown", event => {
if (event.key === "Enter") resizeBtn.click();
});

document.addEventListener("keydown", event => {
if (
event.target instanceof HTMLInputElement ||
event.target instanceof HTMLTextAreaElement
) {
return;
}

if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
event.preventDefault();
if (event.shiftKey) {
redo();
} else {
undo();
}
}

if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
event.preventDefault();
redo();
}
});

render();
updateHistoryButtons();
document.getElementById("savePngBtn").addEventListener("click", () => {
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = width;
    exportCanvas.height = height;

    const exportCtx = exportCanvas.getContext("2d");
    const imageData = exportCtx.createImageData(width, height);

    for (let i = 0; i < pixels.length; i++) {
        const color = pixels[i] || "#000000";
        const hex = color.replace("#", "");
        const offset = i * 4;

        imageData.data[offset] = parseInt(hex.substring(0, 2), 16);
        imageData.data[offset + 1] = parseInt(hex.substring(2, 4), 16);
        imageData.data[offset + 2] = parseInt(hex.substring(4, 6), 16);
        imageData.data[offset + 3] = 255;
    }

    exportCtx.putImageData(imageData, 0, 0);

    const fileName = `led-${width}x${height}.png`;
    const dataUrl = exportCanvas.toDataURL("image/png");

    const binary = atob(dataUrl.split(",")[1]);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    const file = new File([bytes], fileName, {
        type: "image/png"
    });

    if (
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
    ) {
        navigator.share({
            files: [file],
            title: "LEDドット絵"
        }).then(() => {
            status.textContent = "共有しました";
        }).catch(error => {
            if (error.name !== "AbortError") {
                status.textContent = "共有できませんでした";
            }
        });
    } else {
        const link = document.createElement("a");
        link.href = dataUrl;
        link.download = fileName;
        link.click();

        status.textContent = "PNGを出力しました";
    }
});

const pngInput = document.getElementById("pngInput");
const loadPngBtn = document.getElementById("loadPngBtn");

loadPngBtn.addEventListener("click", () => {
    pngInput.click();
});

pngInput.addEventListener("change", event => {
    const file = event.target.files[0];
    if (!file) return;

    if (file.type !== "image/png") {
        status.textContent = "PNGファイルを選択してください";
        return;
    }

    const image = new Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
        const newWidth = image.naturalWidth;
        const newHeight = image.naturalHeight;

        if (
            newWidth < 1 ||
            newHeight < 1 ||
            newWidth > 256 ||
            newHeight > 256 ||
            newWidth * newHeight > 32768
        ) {
            status.textContent = "画像サイズは幅・高さ256ドット以内にしてください";
            URL.revokeObjectURL(url);
            return;
        }

        const before = getSnapshot();

        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = newWidth;
        tempCanvas.height = newHeight;

        const tempCtx = tempCanvas.getContext("2d", {
            willReadFrequently: true
        });

        tempCtx.drawImage(image, 0, 0);

        const imageData = tempCtx.getImageData(
            0, 0, newWidth, newHeight
        );

        const newPixels = [];

        for (let i = 0; i < imageData.data.length; i += 4) {
            const r = imageData.data[i];
            const g = imageData.data[i + 1];
            const b = imageData.data[i + 2];
            const a = imageData.data[i + 3];

            if (a === 0) {
                newPixels.push("#000000");
            } else {
                const hex = [r, g, b]
                    .map(value => value.toString(16).padStart(2, "0"))
                    .join("");

                newPixels.push("#" + hex);
            }
        }

        width = newWidth;
        height = newHeight;
        pixels = newPixels;

        widthInput.value = width;
        heightInput.value = height;

        saveHistory(before);
        render();

        status.textContent =
            `${width} × ${height} ドットのPNGを読み込みました`;

        URL.revokeObjectURL(url);
        pngInput.value = "";
    };

    image.onerror = () => {
        status.textContent = "PNG画像を読み込めませんでした";
        URL.revokeObjectURL(url);
        pngInput.value = "";
    };

    image.src = url;
});
copyCoordinatesBtn.addEventListener("click", async () => {
    const text = coordinateOutput.value;
    if (!text) {
        status.textContent = "コピーする座標がありません";
        return;
    }
    try {
        if (!navigator.clipboard?.writeText) {
            throw new Error("Clipboard API unavailable");
        }
        await navigator.clipboard.writeText(text);
        status.textContent = "座標をコピーしました";
    } catch (error) {
        coordinateOutput.focus();
        coordinateOutput.select();
        status.textContent =
            "座標を選択しました。コピーしてください";
    }
});