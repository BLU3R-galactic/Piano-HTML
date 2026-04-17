document.addEventListener('DOMContentLoaded', () => {

    let pianoSampler = null;
    let samplesLoaded = false;

    // ════════════════════════════════════════════════
    // 0. PRIZE MODAL
    // ════════════════════════════════════════════════
    const prizeModalOverlay = document.getElementById('prize-modal-overlay');
    const prizeModalOk = document.getElementById('prize-modal-ok');
    prizeModalOk.addEventListener('click', () => prizeModalOverlay.classList.add('hidden'));

    // ════════════════════════════════════════════════
    // 1. KEYBOARD MAP — ALL 45 KEYS, 4+ OCTAVES SIMULTANEOUS
    //    Every keyboard key = one chromatic piano note.
    //    Keys read left→right, top→bottom = C ascending chromatically.
    //    Arrow Left/Right shifts the base octave.
    // ════════════════════════════════════════════════

    // All usable keyboard keys in physical order (left→right, row by row)
    const FLAT_KEYS = [
        // Number row (12 keys) → Octave N
        '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=',
        // Q row (12 keys) → Octave N+1
        'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']',
        // A row (11 keys) → Octave N+2 (partial)
        'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'",
        // Z row (10 keys) → Octave N+2 (continuation) + N+3 (start)
        'z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/', '\\', '`']
        ;

    const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    let keyboardOctave = 3; // base octave — N row plays C at this octave

    function getKeyMapping(k) {
        const idx = FLAT_KEYS.indexOf(k);
        if (idx === -1) return null;
        const noteIdx = idx % 12;
        const octaveShift = Math.floor(idx / 12);
        const finalOct = keyboardOctave + octaveShift;
        if (finalOct < 1 || finalOct > 8) return null;
        return { note: NOTE_NAMES[noteIdx], octave: finalOct };
    }

    // ════════════════════════════════════════════════
    // 2. GENERATE PIANO LAYOUT DYNAMICALLY
    // ════════════════════════════════════════════════
    const piano = document.getElementById('piano');
    piano.innerHTML = ''; // ENSURE CLEAN START
    const allNotes = [];
    let whiteCount = 0;

    // A standard piano has 88 keys: A0 to C8
    // Helper to build the list
    function pushNote(note, octave, type) {
        allNotes.push({
            note,
            octave,
            type,
            afterIdx: (type === 'white') ? whiteCount++ : (whiteCount - 1)
        });
    }

    // Octaves 1-7
    for (let oct = 1; oct <= 7; oct++) {
        ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].forEach(n => {
            pushNote(n, oct, n.includes('#') ? 'black' : 'white');
        });
    }

    // Octave 8: C8
    pushNote('C', 8, 'white');

    const totalWhiteKeys = whiteCount; // 52
    allNotes.forEach(k => {
        const noteName = k.note + k.octave;
        const keyDiv = document.createElement('div');
        keyDiv.classList.add('key', k.type);
        keyDiv.dataset.note = noteName;

        if (k.type === 'white') {
            piano.appendChild(keyDiv);
        } else {
            const wPct = 100 / totalWhiteKeys;
            const bPct = wPct * 0.62; // Optimal black key width
            keyDiv.style.left = ((k.afterIdx + 1) * wPct - bPct / 2) + '%';
            keyDiv.style.width = bPct + '%';
            piano.appendChild(keyDiv);
        }
    });

    // ════════════════════════════════════════════════
    // 3. REAL PIANO AUDIO — Tone.Sampler (Salamander)
    // ════════════════════════════════════════════════
    const SAMPLES_BASE = 'https://tonejs.github.io/audio/salamander/';

    const SONG_MANIFEST = {
        turkish: { b64: () => turkishMidiBase64, label: '🎵 Turkish March — Mozart' },
        moonlight: { b64: () => moonlightMidiBase64, label: '🎵 Moonlight Sonata 3rd Mvt — Beethoven' },
        fur_elise: { b64: () => fur_eliseMidiBase64, label: '🎵 Für Elise — Beethoven' },
        chopin_nocturne: { b64: () => chopin_nocturneMidiBase64, label: '🎵 Nocturne Op. 9 No. 2 — Chopin' },
        fantaisie_impromptu: { b64: () => fantaisie_impromptuMidiBase64, label: '🎵 Fantaisie Impromptu — Chopin' },
        bach_prelude: { b64: () => bach_preludeMidiBase64, label: '🎵 Prelude in C Major — Bach' },
        clair_de_lune: { b64: () => clair_de_luneMidiBase64, label: '🎵 Clair de Lune — Debussy' },
        hungarian_rhapsody: { b64: () => hungarian_rhapsodyMidiBase64, label: '🎵 Hungarian Rhapsody No. 2 — Liszt' },
        gymnopedie: { b64: () => gymnopedieMidiBase64, label: '🎵 Gymnopédie No. 1 — Satie' },
        river_flows:        { b64: () => river_flowsMidiBase64,         label: '🎵 River Flows in You — Yiruma' },
    };
    const playBtnsAll = document.querySelectorAll('.play-song-btn');
    const loadingBar = document.getElementById('loading-bar');
    const nowPlayingLabel = document.getElementById('now-playing-label');
    const octaveDisplay = document.getElementById('octave-display');

    playBtnsAll.forEach(b => b.disabled = true);

    pianoSampler = new Tone.Sampler({
        urls: {
            A0: 'A0.mp3',
            C1: 'C1.mp3', 'F#1': 'Fs1.mp3', A1: 'A1.mp3',
            C2: 'C2.mp3', 'F#2': 'Fs2.mp3', A2: 'A2.mp3',
            C3: 'C3.mp3', 'F#3': 'Fs3.mp3', A3: 'A3.mp3',
            C4: 'C4.mp3', 'F#4': 'Fs4.mp3', A4: 'A4.mp3',
            C5: 'C5.mp3', 'F#5': 'Fs5.mp3', A5: 'A5.mp3',
            C6: 'C6.mp3', 'F#6': 'Fs6.mp3', A6: 'A6.mp3',
            C7: 'C7.mp3', 'F#7': 'Fs7.mp3', A7: 'A7.mp3',
            C8: 'C8.mp3',
        },
        release: 1.5,
        baseUrl: SAMPLES_BASE,
        onload: () => {
            samplesLoaded = true;
            loadingBar.classList.add('hidden');
            playBtnsAll.forEach(b => b.disabled = false);
            console.log('🎹 Salamander piano samples loaded!');
        },
        onerror: (err) => {
            console.error('Samples failed:', err);
            loadingBar.classList.add('hidden');
            playBtnsAll.forEach(b => b.disabled = false);
        }
    }).toDestination();

    async function initAudio() { await Tone.start(); }

    // ════════════════════════════════════════════════
    // 4. KEY PRESS (Piano)
    // ════════════════════════════════════════════════
    let activeKeyTimeouts = {};

    function pressKey(note, durationSecs = 0.5) {
        if (pianoSampler && samplesLoaded) {
            try { pianoSampler.triggerAttackRelease(note, durationSecs + 0.1); } catch (e) { }
        }
        const keyEl = document.querySelector(`.key[data-note="${note}"]`);
        if (keyEl) {
            keyEl.classList.add('active');
            if (activeKeyTimeouts[note]) clearTimeout(activeKeyTimeouts[note]);
            activeKeyTimeouts[note] = setTimeout(() => keyEl.classList.remove('active'), durationSecs * 1000);
        }
    }

    function startNote(note) {
        if (pianoSampler && samplesLoaded) {
            try { pianoSampler.triggerAttack(note); } catch (e) { }
        }
        const keyEl = document.querySelector(`.key[data-note="${note}"]`);
        if (keyEl) {
            keyEl.classList.add('active');
            if (activeKeyTimeouts[note]) clearTimeout(activeKeyTimeouts[note]);
        }
    }

    function stopNote(note) {
        if (pianoSampler && samplesLoaded) {
            try { pianoSampler.triggerRelease(note); } catch (e) { }
        }
        const keyEl = document.querySelector(`.key[data-note="${note}"]`);
        if (keyEl) {
            keyEl.classList.remove('active');
        }
    }

    // Mouse / touch on piano keys
    document.querySelectorAll('.key').forEach(key => {
        key.addEventListener('mousedown', async e => {
            if (e.button !== 0) return;
            await initAudio();
            startNote(key.dataset.note);
        });
        key.addEventListener('touchstart', async e => {
            e.preventDefault();
            await initAudio();
            startNote(key.dataset.note);
        });

        // Release events
        key.addEventListener('mouseup', () => stopNote(key.dataset.note));
        key.addEventListener('mouseleave', () => stopNote(key.dataset.note));
        key.addEventListener('touchend', (e) => {
            e.preventDefault();
            stopNote(key.dataset.note);
        });
        key.addEventListener('touchcancel', () => stopNote(key.dataset.note));
    });

    // ════════════════════════════════════════════════
    // 5. KEYBOARD CONTROLS
    // ════════════════════════════════════════════════
    const pressedKeys = new Set();

    function updateOctaveDisplay() {
        if (octaveDisplay) {
            const lo = NOTE_NAMES[0] + keyboardOctave;
            const hiIdx = (FLAT_KEYS.length - 1) % 12;
            const hiOct = keyboardOctave + Math.floor((FLAT_KEYS.length - 1) / 12);
            const hi = NOTE_NAMES[hiIdx] + hiOct;
            octaveDisplay.textContent = `Range: ${lo} → ${hi}  (← → to shift)`;
        }
        rebuildKeyLabels();
    }

    function rebuildKeyLabels() {
        document.querySelectorAll('.key-label[data-kbhint]').forEach(el => el.remove());

        FLAT_KEYS.forEach(kb => {
            const mapping = getKeyMapping(kb);
            if (!mapping) return;
            const fullNote = mapping.note + mapping.octave;
            const keyEl = document.querySelector(`.key[data-note="${fullNote}"]`);
            if (!keyEl) return;

            const label = document.createElement('span');
            label.classList.add('key-label');
            label.dataset.kbhint = 'true';
            // Pretty-print special chars
            const display = { ',': ',', '.': '.', ';': ';', "'": `'`, '-': '-', '=': '=', '[': '[', ']': ']', '/': '/', '\\': '\\', '`': '`' };
            label.textContent = display[kb] ?? kb.toUpperCase();
            keyEl.appendChild(label);
        });
    }

    updateOctaveDisplay();

    document.addEventListener('keydown', async e => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;

        // Octave shift via Arrow keys
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            keyboardOctave = Math.max(1, keyboardOctave - 1);
            updateOctaveDisplay();
            return;
        }
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            keyboardOctave = Math.min(4, keyboardOctave + 1); // max=4 so highest row stays ≤ C8
            updateOctaveDisplay();
            return;
        }

        // Normalise key: lowercase letters, keep symbols/numbers as-is
        const k = (e.key.length === 1 && e.key >= 'A' && e.key <= 'Z')
            ? e.key.toLowerCase()
            : e.key;

        const mapping = getKeyMapping(k);
        if (!mapping) return;
        if (pressedKeys.has(k)) return; // suppress browser key-repeat
        pressedKeys.add(k);

        await initAudio();
        startNote(mapping.note + mapping.octave);
    });

    document.addEventListener('keyup', e => {
        const k = (e.key.length === 1 && e.key >= 'A' && e.key <= 'Z')
            ? e.key.toLowerCase()
            : e.key;

        if (pressedKeys.has(k)) {
            pressedKeys.delete(k);
            const mapping = getKeyMapping(k);
            if (mapping) stopNote(mapping.note + mapping.octave);
        }
    });

    // ════════════════════════════════════════════════
    // 6. SEQUENCER (MIDI PLAYBACK)
    // ════════════════════════════════════════════════
    let isPlaying = false;
    let currentSongData = {};
    let activeTimeouts = [];
    let userStoppedMoonlight = false;
    const stopBtn = document.getElementById('stop-btn');
    function getParsedMidi(songId) {
        if (!currentSongData[songId]) {
            try {
                const manifest = SONG_MANIFEST[songId];
                if (!manifest) return null;
                const b64 = manifest.b64();
                if (!b64) return null;
                const bin = window.atob(b64);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                currentSongData[songId] = new Midi(bytes);
            } catch (e) { console.error('MIDI parse error:', songId, e); }
        }
        return currentSongData[songId];
    }

    async function startPlaying(btn, songId) {
        stopPlaying(true);
        await initAudio();
        isPlaying = true;
        if (songId === 'moonlight') userStoppedMoonlight = false;

        const manifest = SONG_MANIFEST[songId];
        if (manifest && nowPlayingLabel) {
            nowPlayingLabel.textContent = manifest.label;
            nowPlayingLabel.classList.add('active');
        }

        playBtnsAll.forEach(b => { b.classList.remove('playing'); b.disabled = true; });
        btn.classList.add('playing');
        btn.disabled = false;

        const midi = getParsedMidi(songId);
        if (!midi) { stopPlaying(); return; }

        const notes = [];
        midi.tracks.forEach(track => track.notes.forEach(n => notes.push(n)));
        notes.sort((a, b) => a.time - b.time);
        if (!notes.length) { stopPlaying(); return; }

        notes.forEach(note => {
            const t = setTimeout(() => { if (isPlaying) pressKey(note.name, note.duration); }, note.time * 1000);
            activeTimeouts.push(t);
        });

        const lastNote = notes[notes.length - 1];
        const endTime = lastNote.time + lastNote.duration;
        activeTimeouts.push(setTimeout(() => {
            if (songId === 'moonlight' && !userStoppedMoonlight) {
                stopPlaying(true);
                unlockGuitar();
            } else {
                stopPlaying(true);
            }
        }, endTime * 1000));
    }

    function stopPlaying(silent = false) {
        if (!silent && isPlaying) {
            const playing = document.querySelector('.play-song-btn.playing');
            if (playing && playing.dataset.song === 'moonlight') userStoppedMoonlight = true;
        }

        isPlaying = false;
        activeTimeouts.forEach(t => clearTimeout(t));
        activeTimeouts = [];

        if (nowPlayingLabel) {
            nowPlayingLabel.textContent = 'Select a piece below to begin';
            nowPlayingLabel.classList.remove('active');
        }
        playBtnsAll.forEach(btn => { btn.disabled = false; btn.classList.remove('playing'); });
        if (pianoSampler && samplesLoaded) { try { pianoSampler.releaseAll(); } catch (e) { } }
        document.querySelectorAll('.key.active').forEach(k => k.classList.remove('active'));
    }

    playBtnsAll.forEach(btn => btn.addEventListener('click', () => startPlaying(btn, btn.dataset.song)));
    stopBtn.addEventListener('click', () => stopPlaying(false));

    const unlockGuitarBtn = document.getElementById('unlock-guitar-btn');
    if (unlockGuitarBtn) {
        unlockGuitarBtn.addEventListener('click', unlockGuitar);
    }

    // ════════════════════════════════════════════════
    // 7. SECRET GUITAR UNLOCK
    // ════════════════════════════════════════════════
    const secretArea = document.getElementById('secret-guitar-area');

    function unlockGuitar() {
        secretArea.classList.remove('locked');
        secretArea.classList.add('unlocked');
        setTimeout(() => secretArea.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
        if (!document.querySelector('.guitar-string-row')) buildGuitarFretboard();
    }

    const GUITAR_OPEN = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];
    const NUM_FRETS = 8;

    function addSemitones(noteStr, semitones) {
        const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const name = noteStr.slice(0, -1);
        const octave = parseInt(noteStr.slice(-1));
        const idx = NAMES.indexOf(name);
        const total = idx + semitones;
        return NAMES[((total % 12) + 12) % 12] + (octave + Math.floor(total / 12));
    }

    let guitarSynth = null;

    function buildGuitarFretboard() {
        // Advanced Frequency Modulation to physically model a guitar string without MP3s
        const acousticFilter = new Tone.Filter(3500, "lowpass").toDestination();
        const acousticBody = new Tone.EQ3({ low: 3, mid: -2, high: 1 }).connect(acousticFilter);

        // Highly-tuned FM Synth mimicking the harmonic complexity of a plucked string
        guitarSynth = new Tone.PolySynth(Tone.FMSynth, {
            harmonicity: 2.5,
            modulationIndex: 14,
            oscillator: { type: 'triangle' },
            envelope: {
                attack: 0.005, // Sharp pick strike
                decay: 2.5,    // Long string decay
                sustain: 0.1,
                release: 1.5
            },
            modulation: { type: 'square' },
            modulationEnvelope: {
                attack: 0.002,
                decay: 0.2,   // Aggressive harmonic strike that fades fast (string twang)
                sustain: 0,
                release: 0.2
            }
        }).connect(acousticBody);

        const fretboard = document.getElementById('guitar-fretboard');
        GUITAR_OPEN.forEach((openNote, strIdx) => {
            const row = document.createElement('div');
            row.classList.add('guitar-string-row');
            row.dataset.string = strIdx;

            for (let fret = 0; fret < NUM_FRETS; fret++) {
                const note = addSemitones(openNote, fret);
                const cell = document.createElement('div');
                cell.classList.add('guitar-fret-cell');
                cell.dataset.note = note;
                cell.dataset.fret = fret;

                const lbl = document.createElement('span');
                lbl.classList.add('fret-note-label');
                lbl.textContent = note;
                cell.appendChild(lbl);

                cell.addEventListener('mousedown', async () => { await initAudio(); pluckGuitar(cell, note); });
                cell.addEventListener('touchstart', async e => { e.preventDefault(); await initAudio(); pluckGuitar(cell, note); });
                row.appendChild(cell);
            }
            fretboard.appendChild(row);
        });

        // Update string labels
        const lblContainer = document.querySelector('.guitar-string-labels');
        if (lblContainer) {
            lblContainer.innerHTML = '';
            GUITAR_OPEN.forEach(n => { const s = document.createElement('span'); s.textContent = n; lblContainer.appendChild(s); });
        }
    }

    function pluckGuitar(cellEl, note) {
        if (!guitarSynth) return;
        try { guitarSynth.triggerAttackRelease(note, 2.5); } catch (e) { }
        cellEl.classList.add('active');
        setTimeout(() => cellEl.classList.remove('active'), 250);
    }

    // Keys 1-6 pluck open guitar strings when guitar is unlocked
    document.addEventListener('keydown', async e => {
        if (!secretArea.classList.contains('unlocked')) return;
        const guitarKeys = { 'F1': 'E2', 'F2': 'A2', 'F3': 'D3', 'F4': 'G3', 'F5': 'B3', 'F6': 'E4' };
        if (guitarKeys[e.key]) {
            await initAudio();
            const cells = document.querySelectorAll('.guitar-fret-cell[data-fret="0"]');
            const idx = Object.keys(guitarKeys).indexOf(e.key);
            if (cells[idx]) pluckGuitar(cells[idx], guitarKeys[e.key]);
        }
    });
});
