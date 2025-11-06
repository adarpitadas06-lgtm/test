// app.js - Algorithm runtime comparator visualizer
// Author: tailored for user's request

// DOM refs
const arrayContainer = document.getElementById('array-container');
const generateBtn = document.getElementById('generate');
const startBtn = document.getElementById('start');
const pauseBtn = document.getElementById('pause');
const resetBtn = document.getElementById('reset');
const algorithmSelect = document.getElementById('algorithm');
const sizeInput = document.getElementById('size');
const sizeLabel = document.getElementById('sizeLabel');
const speedInput = document.getElementById('speed');
const speedLabel = document.getElementById('speedLabel');

const comparisonsEl = document.getElementById('comparisons');
const swapsEl = document.getElementById('swaps');
const elapsedEl = document.getElementById('elapsed');

const chartCanvas = document.getElementById('chart');
const ctx = chartCanvas.getContext('2d');

// state
let array = [];
let steps = []; // instrumented steps
let playing = false;
let paused = false;
let currentStep = 0;
let comparisons = 0;
let swaps = 0;
let startTime = null;
let animationFrame;
let chartData = { times: [], comps: [], swaps: [] };
let playbackRate = 1.0;

// UI bindings
sizeInput.addEventListener('input', () => {
  sizeLabel.textContent = sizeInput.value;
});
speedInput.addEventListener('input', () => {
  playbackRate = parseFloat(speedInput.value);
  speedLabel.textContent = playbackRate.toFixed(1) + 'x';
});
generateBtn.addEventListener('click', () => {
  generateArray(parseInt(sizeInput.value, 10));
  resetState();
});
startBtn.addEventListener('click', start);
pauseBtn.addEventListener('click', togglePause);
resetBtn.addEventListener('click', () => {
  resetState();
  renderArray();
  drawChart();
});

// initial
sizeLabel.textContent = sizeInput.value;
speedLabel.textContent = speedInput.value + 'x';
generateArray(parseInt(sizeInput.value, 10));
drawChart();

// Generate random array
function generateArray(n=30) {
  array = Array.from({length:n}, () => Math.floor(Math.random()*100)+5);
  renderArray();
}

// Render bars
function renderArray(highlights = {}) {
  arrayContainer.innerHTML = '';
  const max = Math.max(...array);
  for (let i=0;i<array.length;i++){
    const val = array[i];
    const bar = document.createElement('div');
    bar.className = 'bar';
    if (highlights.comparing && highlights.comparing.includes(i)) bar.classList.add('comparing');
    if (highlights.swapping && highlights.swapping.includes(i)) bar.classList.add('swapping');
    if (highlights.sorted && highlights.sorted.includes(i)) bar.classList.add('sorted');

    const heightPerc = (val / max) * 100;
    bar.style.height = `${heightPerc}%`;
    bar.title = val;
    bar.textContent = ''; // hide text at small widths - could show if desired
    arrayContainer.appendChild(bar);
  }
}

// Instrumentation primitives used by algorithms
function recordCompare(i,j){
  steps.push({type:'compare', i, j});
}
function recordSwap(i,j){
  steps.push({type:'swap', i, j});
}
function recordWrite(i,val){
  steps.push({type:'write', i, val});
}
function recordMarkSorted(i){
  steps.push({type:'sorted', i});
}

// Algorithms that push steps
function instrumentedBubble(arr){
  const a = arr.slice();
  const n = a.length;
  for (let i=0;i<n;i++){
    for (let j=0;j<n-1-i;j++){
      recordCompare(j, j+1);
      if (a[j] > a[j+1]){
        recordSwap(j, j+1);
        const tmp = a[j]; a[j] = a[j+1]; a[j+1] = tmp;
      }
    }
    recordMarkSorted(n-1-i);
  }
  recordMarkSorted(0);
}

function instrumentedInsertion(arr){
  const a = arr.slice();
  const n = a.length;
  for (let i=1;i<n;i++){
    let key = a[i];
    let j = i-1;
    recordCompare(i, j);
    while (j>=0 && a[j] > key){
      recordCompare(j, j+1);
      recordWrite(j+1, a[j]);
      a[j+1] = a[j];
      j--;
    }
    recordWrite(j+1, key);
  }
  for (let k=0;k<n;k++) recordMarkSorted(k);
}

function instrumentedSelection(arr){
  const a = arr.slice();
  const n = a.length;
  for (let i=0;i<n-1;i++){
    let min=i;
    for (let j=i+1;j<n;j++){
      recordCompare(min,j);
      if (a[j] < a[min]) min = j;
    }
    if (min !== i){
      recordSwap(i,min);
      const tmp = a[i]; a[i] = a[min]; a[min] = tmp;
    }
    recordMarkSorted(i);
  }
  recordMarkSorted(n-1);
}

function instrumentedMerge(arr){
  const a = arr.slice();
  function mergeSort(l,r){
    if (l>=r) return;
    const m = Math.floor((l+r)/2);
    mergeSort(l,m); mergeSort(m+1,r);
    // merge
    let i=l,j=m+1, tmp=[];
    while(i<=m && j<=r){
      recordCompare(i,j);
      if (a[i] <= a[j]){ tmp.push(a[i++]); }
      else { tmp.push(a[j++]); }
    }
    while(i<=m){ tmp.push(a[i++]); }
    while(j<=r){ tmp.push(a[j++]); }
    for (let k=0;k<tmp.length;k++){
      recordWrite(l+k, tmp[k]);
      a[l+k] = tmp[k];
    }
    // optional: mark midpoint sorted range (we'll mark at the end)
  }
  mergeSort(0,a.length-1);
  for (let i=0;i<a.length;i++) recordMarkSorted(i);
}

function instrumentedQuick(arr){
  const a = arr.slice();
  function qs(l,r){
    if (l>=r) return;
    const pivot = a[Math.floor((l+r)/2)];
    let i=l,j=r;
    while (i<=j){
      recordCompare(i, Math.floor((l+r)/2));
      while (a[i] < pivot){ recordCompare(i, Math.floor((l+r)/2)); i++; }
      recordCompare(j, Math.floor((l+r)/2));
      while (a[j] > pivot){ recordCompare(j, Math.floor((l+r)/2)); j--; }
      if (i<=j){
        recordSwap(i,j);
        const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        i++; j--;
      }
    }
    if (l < j) qs(l, j);
    if (i < r) qs(i, r);
  }
  qs(0,a.length-1);
  for (let k=0;k<a.length;k++) recordMarkSorted(k);
}

// prepare steps based on chosen algorithm
function prepareSteps(){
  steps = [];
  const alg = algorithmSelect.value;
  switch(alg){
    case 'bubble': instrumentedBubble(array); break;
    case 'insertion': instrumentedInsertion(array); break;
    case 'selection': instrumentedSelection(array); break;
    case 'merge': instrumentedMerge(array); break;
    case 'quick': instrumentedQuick(array); break;
  }
}

// playback engine
function start(){
  if (playing) return;
  prepareSteps();
  comparisons = 0; swaps = 0;
  comparisonsEl.textContent = 0;
  swapsEl.textContent = 0;
  chartData = { times:[], comps:[], swaps:[] };
  startTime = performance.now();
  currentStep = 0;
  playing = true;
  paused = false;
  startBtn.disabled = true;
  pauseBtn.disabled = false;
  resetBtn.disabled = false;
  generateBtn.disabled = true;
  sizeInput.disabled = true;
  algorithmSelect.disabled = true;
  runPlayback();
}

function togglePause(){
  if (!playing) return;
  paused = !paused;
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  if (!paused) runPlayback();
}

async function runPlayback(){
  let lastDraw = performance.now();
  while (playing && currentStep < steps.length && !paused){
    const step = steps[currentStep];
    const now = performance.now();
    const elapsed = (now - startTime) / 1000;
    // throttle based on playbackRate
    // compute a base delay per step:
    const baseDelay = Math.max(2, 20 / playbackRate); // ms
    // execute step
    applyStep(step);
    // sample for chart every ~30-80ms
    if (now - lastDraw > (80 / playbackRate)){
      chartData.times.push(elapsed);
      chartData.comps.push(comparisons);
      chartData.swaps.push(swaps);
      drawChart();
      lastDraw = now;
    }
    currentStep++;
    // small await to yield to renderer (controls effective speed)
    await sleep(baseDelay);
  }

  // finish
  if (currentStep >= steps.length){
    // mark all sorted for final visual
    renderArray({sorted: Array.from({length:array.length}, (_,i)=>i)});
    chartData.times.push((performance.now() - startTime)/1000);
    chartData.comps.push(comparisons);
    chartData.swaps.push(swaps);
    drawChart();
    playing = false;
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    resetBtn.disabled = false;
    generateBtn.disabled = false;
    sizeInput.disabled = false;
    algorithmSelect.disabled = false;
  }
}

// apply a single instrumented step to array and visuals
function applyStep(step){
  switch(step.type){
    case 'compare':
      comparisons++;
      comparisonsEl.textContent = comparisons;
      // highlight bars being compared
      renderArray({comparing:[step.i, step.j]});
      break;
    case 'swap':
      swaps++;
      swapsEl.textContent = swaps;
      // swap values in array and highlight swap
      [array[step.i], array[step.j]] = [array[step.j], array[step.i]];
      renderArray({swapping:[step.i, step.j]});
      break;
    case 'write':
      swaps++; // treat writes as swaps/overwrites
      swapsEl.textContent = swaps;
      array[step.i] = step.val;
      renderArray({swapping:[step.i]});
      break;
    case 'sorted':
      // mark single index as sorted (green)
      renderArray({sorted:[step.i]});
      break;
  }
  elapsedEl.textContent = ((performance.now() - startTime)/1000).toFixed(3);
}

// tiny sleep helper
function sleep(ms){ return new Promise(resolve => setTimeout(resolve, ms)); }

// Reset the state so we can generate/run again
function resetState(){
  playing = false;
  paused = false;
  currentStep = 0;
  comparisons = 0;
  swaps = 0;
  comparisonsEl.textContent = '0';
  swapsEl.textContent = '0';
  elapsedEl.textContent = '0.000';
  steps = [];
  chartData = { times: [], comps: [], swaps: [] };
  startBtn.disabled = false;
  pauseBtn.disabled = true;
  pauseBtn.textContent = 'Pause';
  resetBtn.disabled = true;
  generateBtn.disabled = false;
  sizeInput.disabled = false;
  algorithmSelect.disabled = false;
}

// chart drawing (simple line chart)
function drawChart(){
  const w = chartCanvas.width = chartCanvas.clientWidth * devicePixelRatio;
  const h = chartCanvas.height = chartCanvas.clientHeight * devicePixelRatio;
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.scale(devicePixelRatio, devicePixelRatio);

  // draw grid
  const cw = chartCanvas.clientWidth;
  const ch = chartCanvas.clientHeight;
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.02)';
  ctx.fillRect(0,0,cw,ch);
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let i=0;i<=4;i++){
    ctx.moveTo(0, (ch/4)*i);
    ctx.lineTo(cw, (ch/4)*i);
  }
  ctx.stroke();

  if (chartData.times.length < 2){ ctx.restore(); return; }

  // compute scales
  const maxTime = Math.max(...chartData.times);
  const maxComps = Math.max(...chartData.comps) || 1;
  const maxSwaps = Math.max(...chartData.swaps) || 1;
  const maxY = Math.max(maxComps, maxSwaps);

  const pad = 12;
  const plotW = cw - pad*2;
  const plotH = ch - pad*2;

  // draw comparisons line (yellow)
  ctx.beginPath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,216,107,0.95)'; // comparisons
  chartData.times.forEach((t, idx) => {
    const x = pad + (t / maxTime) * plotW;
    const y = pad + plotH - (chartData.comps[idx] / maxY) * plotH;
    if (idx === 0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  });
  ctx.stroke();

  // draw swaps line (red)
  ctx.beginPath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,90,90,0.95)';
  chartData.times.forEach((t, idx) => {
    const x = pad + (t / maxTime) * plotW;
    const y = pad + plotH - (chartData.swaps[idx] / maxY) * plotH;
    if (idx === 0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  });
  ctx.stroke();

  // axes labels
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '12px system-ui, Arial';
  ctx.fillText('Time (s) →', cw - 64, ch - 6);
  ctx.fillText('Ops ↑', 6, 12);

  ctx.restore();
}
