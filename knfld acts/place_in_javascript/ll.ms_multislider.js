autowatch = 1;
inlets = 1;
outlets = 3;

let numSliders = 8;
let values = [];
let weights = [];
let total_ms = 1000.0;
let contiguousMode = 0;
let playbackSlider = -1;

declareattribute({
    name: "steps",
    type: "long",
    default: 8,
    min: 1,
    max: 512,
    setter: "set_steps",
    getter: "get_steps",
    label: "Steps (Slider Count)"
});

declareattribute({
    name: "total_ms",
    type: "float",
    default: 1000.0,
    min: 1.0,
    setter: "set_total_ms",
    getter: "get_total_ms",
    label: "Total Time (ms)"
});

declareattribute({
    name: "contiguous",
    type: "long",
    style: "onoff",
    default: 0,
    setter: "set_contiguous",
    getter: "get_contiguous",
    label: "Contiguous / Smoothed Mode"
});

declareattribute({
    name: "active",
    type: "long",
    default: 0,
    min: 0,
    setter: "set_active",
    getter: "get_active",
    label: "Active Step Index (1-based)"
});

let activeSlider = -1;
let isResizing = false;
let lastMouseX = 0;

const bgColor = [0.16, 0.16, 0.18, 1.0];
const sliderColor = [0.45, 0.72, 0.85, 1.0];
const sliderHoverColor = [0.55, 0.82, 0.95, 1.0];
const sliderPlaybackColor = [0.68, 0.90, 1.0, 1.0];
const lineColor = [0.75, 0.92, 1.0, 1.0];
const borderColor = [0.08, 0.08, 0.09, 1.0];
const textColor = [0.85, 0.85, 0.85, 0.8];

function initSliders(count) {
    numSliders = Math.max(1, Math.floor(count));
    values = new Array(numSliders).fill(0.5);
    weights = new Array(numSliders).fill(1.0 / numSliders);
    mgraphics.redraw();
}

initSliders(numSliders);
mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

function getvalueof() {
    let state = [numSliders, total_ms, contiguousMode];
    for (let i = 0; i < numSliders; i++) {
        state.push(values[i]);
    }
    for (let i = 0; i < numSliders; i++) {
        state.push(weights[i]);
    }
    return state;
}

function setvalueof() {
    let args = arrayfromargs(arguments);
    if (args.length < 3) return;

    let savedSteps = Math.max(1, Math.floor(args[0]));
    let savedTotalMs = Math.max(1.0, parseFloat(args[1]));
    let savedContiguous = args[2] ? 1 : 0;

    if (args.length >= 3 + (savedSteps * 2)) {
        numSliders = savedSteps;
        total_ms = savedTotalMs;
        contiguousMode = savedContiguous;

        values = new Array(numSliders);
        weights = new Array(numSliders);

        for (let i = 0; i < numSliders; i++) {
            values[i] = clamp(parseFloat(args[3 + i]), 0.0, 1.0);
            weights[i] = Math.max(0.0001, parseFloat(args[3 + numSliders + i]));
        }

        if (playbackSlider >= numSliders) {
            playbackSlider = -1;
        }
        normalizeWeights();
        mgraphics.redraw();
        bang();
    }
}

function set_steps(n) {
    n = Math.max(1, Math.floor(n));
    if (n === numSliders && values.length === n) return;

    let oldValues = values.slice();
    let oldWeights = weights.slice();
    numSliders = n;

    values = new Array(numSliders).fill(0.5);
    weights = new Array(numSliders).fill(1.0 / numSliders);

    let copyLen = Math.min(oldValues.length, numSliders);
    for (let i = 0; i < copyLen; i++) {
        values[i] = oldValues[i];
        weights[i] = oldWeights[i];
    }
    if (playbackSlider >= numSliders) {
        playbackSlider = -1;
    }
    normalizeWeights();
    notifyclients();
    mgraphics.redraw();
}

function get_steps() {
    return numSliders;
}

function set_total_ms(ms) {
    total_ms = Math.max(1.0, parseFloat(ms));
    notifyclients();
    mgraphics.redraw();
}

function get_total_ms() {
    return total_ms;
}

function set_contiguous(state) {
    contiguousMode = state ? 1 : 0;
    notifyclients();
    mgraphics.redraw();
}

function get_contiguous() {
    return contiguousMode;
}

function set_active(index) {
    let idx = Math.floor(index) - 1;
    if (idx < 0 || idx >= numSliders) {
        playbackSlider = -1;
    } else {
        playbackSlider = idx;
    }
    mgraphics.redraw();
}

function get_active() {
    return playbackSlider >= 0 ? playbackSlider + 1 : 0;
}

function smooth(state) {
    set_contiguous(state);
}

function fetch(index) {
    let idx = Math.floor(index) - 1;
    if (idx >= 0 && idx < numSliders) {
        let sliderMs = weights[idx] * total_ms;
        outlet(2, sliderMs);
        outlet(1, values[idx]);
    }
}

function bang() {
    outlet(0, values);
}

function list() {
    let args = arrayfromargs(arguments);
    let len = Math.min(args.length, numSliders);
    for (let i = 0; i < len; i++) {
        values[i] = clamp(args[i], 0.0, 1.0);
    }
    notifyclients();
    mgraphics.redraw();
    bang();
}

function set(idx, val, ms) {
    let zeroIdx = Math.floor(idx) - 1;
    if (zeroIdx >= 0 && zeroIdx < numSliders) {
        values[zeroIdx] = clamp(val, 0.0, 1.0);
        if (ms !== undefined && numSliders > 1) {
            setSliderWidthMs(zeroIdx, ms);
        }
        notifyclients();
        mgraphics.redraw();
    }
}

function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
}

function normalizeWeights() {
    let sum = weights.reduce((a, b) => a + b, 0);
    if (sum <= 0) {
        weights.fill(1.0 / numSliders);
    } else {
        for (let i = 0; i < numSliders; i++) {
            weights[i] /= sum;
        }
    }
}

function setSliderWidthMs(idx, targetMs) {
    if (numSliders <= 1) return;
    let minWeight = 0.02;
    let maxWeight = 1.0 - (minWeight * (numSliders - 1));
    
    let newWeight = clamp(targetMs / total_ms, minWeight, maxWeight);
    let oldWeight = weights[idx];
    let diff = newWeight - oldWeight;
    
    weights[idx] = newWeight;
    
    let remainingSum = 1.0 - oldWeight;
    if (remainingSum > 0) {
        for (let i = 0; i < numSliders; i++) {
            if (i !== idx) {
                weights[i] -= diff * (weights[i] / remainingSum);
                weights[i] = Math.max(minWeight, weights[i]);
            }
        }
    }
    normalizeWeights();
}

function paint() {
    let width = mgraphics.size[0];
    let height = mgraphics.size[1];

    mgraphics.set_source_rgba(bgColor);
    mgraphics.rectangle(0, 0, width, height);
    mgraphics.fill();

    if (contiguousMode === 1) {
        let points = [];
        let currentX = 0;

        for (let i = 0; i < numSliders; i++) {
            let sliderW = weights[i] * width;
            let centerX = currentX + (sliderW * 0.5);
            let y = height - (values[i] * height);
            points.push({ x: centerX, y: y, startX: currentX, w: sliderW });
            currentX += sliderW;
        }

        if (playbackSlider >= 0 && playbackSlider < points.length) {
            mgraphics.set_source_rgba(sliderPlaybackColor[0], sliderPlaybackColor[1], sliderPlaybackColor[2], 0.25);
            mgraphics.rectangle(points[playbackSlider].startX, 0, points[playbackSlider].w, height);
            mgraphics.fill();
        }

        mgraphics.set_source_rgba(sliderColor[0], sliderColor[1], sliderColor[2], 0.55);
        mgraphics.move_to(0, height);
        mgraphics.line_to(0, points[0].y);
        for (let i = 0; i < points.length; i++) {
            mgraphics.line_to(points[i].x, points[i].y);
        }
        mgraphics.line_to(width, points[points.length - 1].y);
        mgraphics.line_to(width, height);
        mgraphics.close_path();
        mgraphics.fill();

        mgraphics.set_source_rgba(lineColor);
        mgraphics.set_line_width(2.0);
        mgraphics.move_to(0, points[0].y);
        for (let i = 0; i < points.length; i++) {
            mgraphics.line_to(points[i].x, points[i].y);
        }
        mgraphics.line_to(width, points[points.length - 1].y);
        mgraphics.stroke();

        for (let i = 0; i < points.length; i++) {
            mgraphics.set_source_rgba(borderColor[0], borderColor[1], borderColor[2], 0.4);
            mgraphics.set_line_width(1.0);
            mgraphics.move_to(points[i].startX, 0);
            mgraphics.line_to(points[i].startX, height);
            mgraphics.stroke();

            let isPlayback = (i === playbackSlider);
            let isMouseActive = (i === activeSlider);
            mgraphics.set_source_rgba(isPlayback ? sliderPlaybackColor : (isMouseActive ? [1, 1, 1, 1] : lineColor));
            mgraphics.arc(points[i].x, points[i].y, (isPlayback || isMouseActive) ? 5.0 : 3.0, 0, Math.PI * 2);
            mgraphics.fill();

            if (points[i].w > 28) {
                mgraphics.set_source_rgba(textColor);
                mgraphics.select_font_face("Lato", "normal", "normal");
                mgraphics.set_font_size(9);
                let msLabel = Math.round(weights[i] * total_ms) + "ms";
                mgraphics.move_to(points[i].startX + 4, height - 6);
                mgraphics.show_text(msLabel);
            }
        }
    } else {
        let currentX = 0;

        for (let i = 0; i < numSliders; i++) {
            let sliderW = weights[i] * width;
            let sliderH = values[i] * height;
            let sliderY = height - sliderH;

            if (i === playbackSlider) {
                mgraphics.set_source_rgba(sliderPlaybackColor[0], sliderPlaybackColor[1], sliderPlaybackColor[2], 0.18);
                mgraphics.rectangle(currentX, 0, sliderW, height);
                mgraphics.fill();
                mgraphics.set_source_rgba(sliderPlaybackColor);
            } else if (i === activeSlider) {
                mgraphics.set_source_rgba(sliderHoverColor);
            } else {
                mgraphics.set_source_rgba(sliderColor);
            }

            mgraphics.rectangle(currentX, sliderY, sliderW, sliderH);
            mgraphics.fill();

            mgraphics.set_source_rgba(borderColor);
            mgraphics.set_line_width(1.5);
            mgraphics.move_to(currentX, 0);
            mgraphics.line_to(currentX, height);
            mgraphics.stroke();

            if (sliderW > 28) {
                mgraphics.set_source_rgba(textColor);
                mgraphics.select_font_face("Lato", "normal", "normal");
                mgraphics.set_font_size(9);
                let msLabel = Math.round(weights[i] * total_ms) + "ms";
                mgraphics.move_to(currentX + 4, height - 6);
                mgraphics.show_text(msLabel);
            }

            currentX += sliderW;
        }
    }

    mgraphics.set_source_rgba(borderColor);
    mgraphics.set_line_width(2);
    mgraphics.rectangle(0, 0, width, height);
    mgraphics.stroke();
}

function onclick(x, y, but, cmd, shift, capslock, option, ctrl) {
    let width = mgraphics.size[0];
    let height = mgraphics.size[1];
    
    let currentX = 0;
    activeSlider = -1;
    for (let i = 0; i < numSliders; i++) {
        let sliderW = weights[i] * width;
        if (x >= currentX && x <= currentX + sliderW) {
            activeSlider = i;
            break;
        }
        currentX += sliderW;
    }

    if (activeSlider !== -1) {
        isResizing = (cmd === 1 || ctrl === 1);
        lastMouseX = x;

        if (!isResizing) {
            values[activeSlider] = clamp(1.0 - (y / height), 0.0, 1.0);
            notifyclients();
            fetch(activeSlider + 1);
            bang();
        }
        mgraphics.redraw();
    }
}

function ondrag(x, y, but, cmd, shift, capslock, option, ctrl) {
    if (but === 0) {
        activeSlider = -1;
        isResizing = false;
        mgraphics.redraw();
        return;
    }

    let width = mgraphics.size[0];
    let height = mgraphics.size[1];

    if (isResizing && activeSlider !== -1 && numSliders > 1) {
        let deltaX = x - lastMouseX;
        lastMouseX = x;

        let deltaWeight = deltaX / width;
        let targetMs = (weights[activeSlider] + deltaWeight) * total_ms;
        
        setSliderWidthMs(activeSlider, targetMs);
        notifyclients();
        fetch(activeSlider + 1);
        mgraphics.redraw();
    } else if (!isResizing) {
        let currentX = 0;
        for (let i = 0; i < numSliders; i++) {
            let sliderW = weights[i] * width;
            if (x >= currentX && x <= currentX + sliderW) {
                activeSlider = i;
                values[i] = clamp(1.0 - (y / height), 0.0, 1.0);
                notifyclients();
                fetch(i + 1);
                bang();
                break;
            }
            currentX += sliderW;
        }
        mgraphics.redraw();
    }
}