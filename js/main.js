const letters = "abcdefghijklmnopqrstuvwxyz";
const PARTS = 8;

// words grouped by category
const words = {
    programming: ["php", "javascript", "go", "scala", "fortran", "mysql", "python", "typescript", "kotlin", "swift", "ruby", "rust", "haskell", "react", "angular", "svelte", "docker", "github", "compiler", "variable", "function", "boolean", "recursion", "algorithm", "database", "frontend", "backend", "framework", "terminal", "browser", "keyboard", "debugger"],
    movies: ["Prestige", "Inception", "Parasite", "Interstellar", "Whiplash", "Memento", "Coco", "Up", "Gladiator", "Titanic", "Avatar", "Casablanca", "Jaws", "Alien", "Rocky", "Amadeus", "Vertigo", "Psycho", "Goodfellas", "Arrival", "Dune", "Joker", "Frozen", "Ratatouille", "The Matrix", "Toy Story", "Finding Nemo", "Spirited Away", "Back To The Future"],
    people: ["Albert Einstein", "Hitchcock", "Alexander", "Cleopatra", "Mahatma Gandhi", "Marie Curie", "Isaac Newton", "Nikola Tesla", "Ada Lovelace", "Leonardo Da Vinci", "Naguib Mahfouz", "Umm Kulthum", "Ibn Battuta", "Mozart", "Shakespeare", "Galileo", "Frida Kahlo", "Nelson Mandela", "Alan Turing", "Charles Darwin"],
    countries: ["Syria", "Palestine", "Yemen", "Egypt", "Bahrain", "Qatar", "Morocco", "Tunisia", "Algeria", "Jordan", "Lebanon", "Oman", "Kuwait", "Sudan", "Iraq", "Japan", "Brazil", "Canada", "Mexico", "Norway", "Portugal", "Argentina", "Indonesia", "Kenya", "Iceland", "Vietnam", "Australia"],
    animals: ["Elephant", "Giraffe", "Penguin", "Dolphin", "Cheetah", "Kangaroo", "Octopus", "Flamingo", "Hedgehog", "Chameleon", "Crocodile", "Butterfly", "Squirrel", "Tortoise", "Falcon", "Camel", "Panther", "Hippopotamus", "Koala", "Jellyfish", "Pelican", "Raccoon"],
    food: ["Falafel", "Koshari", "Shawarma", "Lasagna", "Croissant", "Pancake", "Avocado", "Pomegranate", "Cinnamon", "Pistachio", "Dumpling", "Burrito", "Risotto", "Hummus", "Mango", "Watermelon", "Blueberry", "Tiramisu", "Baklava", "Basbousa", "Molokhia"],
    sports: ["Football", "Basketball", "Volleyball", "Tennis", "Badminton", "Cricket", "Marathon", "Swimming", "Cycling", "Gymnastics", "Archery", "Fencing", "Karate", "Handball", "Snooker", "Skateboarding", "Surfing", "Boxing", "Rowing", "Climbing"],
};

// lives and score multiplier per level; easy also starts with one letter shown
const levels = {
    easy: { lives: 8, mult: 1, freebie: true },
    normal: { lives: 8, mult: 2, freebie: false },
    hard: { lives: 6, mult: 3, freebie: false },
};

const $ = (s) => document.querySelector(s);
const lettersContainer = $(".letters");
const lGuess = $(".letters-guess");
const parts = document.querySelectorAll(".part");
const livesBox = $(".lives");
const soundBtn = $(".sound");
const hintBtn = $(".hint-btn");
const chips = $(".chips");
const resultModal = new bootstrap.Modal(document.getElementById("result"));

const saved = JSON.parse(localStorage.getItem("hangman-settings") || "{}");
let level = levels[saved.level] ? saved.level : "normal";
let pick = saved.category === "any" || words[saved.category] ? saved.category : "any";
let muted = localStorage.getItem("hangman-muted") === "1";

let selectedWord = "";
let wrong = 0;
let over = false;
let hintsUsed = 0;
let found = new Set();

/* stats */

const stats = () => ({ played: 0, won: 0, streak: 0, best: 0, high: 0, score: 0, ...JSON.parse(localStorage.getItem("hangman-stats") || "{}") });
const saveStats = (s) => localStorage.setItem("hangman-stats", JSON.stringify(s));

const showStats = () => {
    const s = stats();
    $(".score").textContent = s.score;
    $(".streak").textContent = s.streak;
    $(".st-played").textContent = s.played;
    $(".st-rate").textContent = `${s.played ? Math.round((s.won / s.played) * 100) : 0}%`;
    $(".st-best").textContent = s.best;
    $(".st-high").textContent = s.high;
};

/* settings */

const saveSettings = () => localStorage.setItem("hangman-settings", JSON.stringify({ level, category: pick }));

chips.innerHTML = ["any", ...Object.keys(words)].map((c) => `<button type="button" role="radio" data-cat="${c}">${c === "any" ? "Any" : c}</button>`).join("");

const markSettings = () => {
    document.querySelectorAll("[data-level]").forEach((b) => b.setAttribute("aria-checked", b.dataset.level === level));
    chips.querySelectorAll("[data-cat]").forEach((b) => b.setAttribute("aria-checked", b.dataset.cat === pick));
};

document.querySelectorAll("[data-level]").forEach((b) =>
    b.addEventListener("click", () => {
        level = b.dataset.level;
        saveSettings();
        newGame();
    }),
);

chips.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    pick = b.dataset.cat;
    saveSettings();
    newGame();
});

/* sound */

const play = (id) => {
    if (muted) return;
    const audio = document.getElementById(id);
    audio.currentTime = 0;
    audio.play().catch(() => {});
};

const setSound = () => {
    soundBtn.setAttribute("aria-pressed", muted);
    soundBtn.setAttribute("aria-label", muted ? "Turn sounds on" : "Mute sounds");
    soundBtn.innerHTML = `<i class="fa-solid ${muted ? "fa-volume-xmark" : "fa-volume-high"}"></i>`;
};

soundBtn.addEventListener("click", () => {
    muted = !muted;
    localStorage.setItem("hangman-muted", muted ? "1" : "0");
    setSound();
});

/* round */

lettersContainer.innerHTML = [...letters].map((l) => `<button type="button" class="letter-box" data-letter="${l}">${l}</button>`).join("");

const lives = () => levels[level].lives;
const chars = () => [...selectedWord.replace(/ /g, "").toLowerCase()];
const slots = () => [...lGuess.querySelectorAll(".slot")];

// hard mode has fewer lives, so each miss draws more of the figure
const drawParts = () => {
    const n = Math.min(PARTS, Math.round((wrong * PARTS) / lives()));
    parts.forEach((p, i) => p.classList.toggle("drawn", i < n));
};

const renderLives = () => {
    livesBox.innerHTML = Array.from({ length: lives() }, (_, i) => `<span class="life ${i < lives() - wrong ? "" : "lost"}"></span>`).join("");
    livesBox.setAttribute("aria-label", `${lives() - wrong} lives left`);
    hintBtn.disabled = over || lives() - wrong <= 1;
};

function newGame() {
    resultModal.hide();
    const cat = pick === "any" ? Object.keys(words)[Math.floor(Math.random() * Object.keys(words).length)] : pick;
    const list = words[cat];
    let next;
    do next = list[Math.floor(Math.random() * list.length)];
    while (next === selectedWord && list.length > 1);
    selectedWord = next;
    $(".category span").textContent = cat;

    wrong = 0;
    hintsUsed = 0;
    over = false;
    found = new Set();
    document.body.classList.remove("is-won", "is-lost");
    drawParts();

    lGuess.innerHTML = "";
    selectedWord.split(" ").forEach((part) => {
        const group = document.createElement("span");
        group.className = "word-part";
        group.innerHTML = [...part].map(() => `<span class="slot"></span>`).join("");
        lGuess.append(group);
    });

    document.querySelectorAll(".letter-box").forEach((b) => {
        b.disabled = false;
        b.classList.remove("clicked", "hit", "miss", "given");
    });

    markSettings();
    renderLives();
    if (levels[level].freebie) reveal(chars()[0], "given");
}

// fill every slot for a letter and lock its key
function reveal(letter, how = "hit") {
    found.add(letter);
    chars().forEach((c, i) => {
        if (c === letter) {
            slots()[i].textContent = letter;
            slots()[i].classList.add("filled");
        }
    });
    const key = lettersContainer.querySelector(`[data-letter="${letter}"]`);
    if (key) {
        key.disabled = true;
        key.classList.add("clicked", how);
    }
    if (chars().every((c) => found.has(c))) end(true);
}

function guess(letter) {
    const button = lettersContainer.querySelector(`[data-letter="${letter}"]`);
    if (over || !button || button.disabled) return;

    if (chars().includes(letter)) {
        play("success");
        reveal(letter);
    } else {
        button.disabled = true;
        button.classList.add("clicked", "miss");
        wrong++;
        drawParts();
        renderLives();
        play("fail");
        if (wrong >= lives()) end(false);
    }
}

hintBtn.addEventListener("click", () => {
    if (over || lives() - wrong <= 1) return;
    const missing = [...new Set(chars())].filter((c) => !found.has(c));
    if (!missing.length) return;
    hintsUsed++;
    wrong++;
    drawParts();
    renderLives();
    reveal(missing[Math.floor(Math.random() * missing.length)], "given");
});

function end(won) {
    if (over) return;
    over = true;
    document.body.classList.add(won ? "is-won" : "is-lost");
    document.querySelectorAll(".letter-box").forEach((b) => (b.disabled = true));
    renderLives();

    if (!won) {
        const all = [...selectedWord.replace(/ /g, "")];
        slots().forEach((s, i) => {
            if (!s.textContent) {
                s.textContent = all[i].toLowerCase();
                s.classList.add("missed");
            }
        });
    }

    // points: lives left and word length, times the level multiplier
    const points = won ? ((lives() - wrong) * 10 + chars().length * 2) * levels[level].mult : 0;
    const s = stats();
    s.played++;
    if (won) {
        s.won++;
        s.streak++;
        s.score += points;
        s.best = Math.max(s.best, s.streak);
        s.high = Math.max(s.high, points);
    } else s.streak = 0;
    saveStats(s);
    showStats();

    $(".result-tag").textContent = won ? "You got it" : "Out of chalk";
    $("#result-title").textContent = won ? (wrong === 0 ? "Flawless!" : "Nicely done") : "Game over";
    $(".result-word").innerHTML = `The word was <strong></strong>.`;
    $(".result-word strong").textContent = selectedWord;
    $(".result-points").textContent = won ? `+${points} points${hintsUsed ? ` · ${hintsUsed} hint${hintsUsed > 1 ? "s" : ""} used` : ""} · streak ${s.streak}` : "Streak reset. Shake it off.";
    setTimeout(() => over && resultModal.show(), won ? 500 : 900);
}

lettersContainer.addEventListener("click", (e) => {
    const b = e.target.closest(".letter-box");
    if (b) guess(b.dataset.letter);
});

document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[a-z]$/i.test(e.key)) guess(e.key.toLowerCase());
    else if (e.key === "Enter" && over && !e.target.closest("button")) {
        e.preventDefault();
        newGame();
    }
});

$(".again").addEventListener("click", newGame);
$(".restart").addEventListener("click", newGame);

setSound();
showStats();
newGame();
