// 首頁: 把同一題的重播、單筆學習、筆記排在同一列
// 做好的題目來自 data/index.json, 筆記來自 notes/index.json, 新增後首頁會自動更新

// 有單筆學習的練習
const LEARN_DATASET = "abs_down";
const LESSON_LIST_SCROLL_KEY = "lessonListScrollY";

// 四個階段, 跟 EXERCISES.md 一致。upcoming 是還沒做的題目, 做好並產生 JSON 後會自動換成可以點的那一列
const stages = [
    { title: "神經網路", first: 1, last: 12, upcoming: {} },
    { title: "分類：從猜數字變成猜機率", first: 13, last: 14, upcoming: { 14: "把 XOR 的兩種點分開" } },
    {
        title: "強化學習：AI 怎麼從獎勵學會做決定？", first: 15, last: 19, upcoming: {
            "18B+": "讓神經網路回頭複習走過的經驗",
            "18C": "障礙物變快，還跳得過嗎？",
            19: "訓練神經網路玩 Chrome 恐龍",
        },
    },
    {
        title: "語言模型：一次猜一個字", first: 20, last: 25, upcoming: {
            20: "把平面上的點分成三群",
            "20A": "（選修）回到拉霸機，直接學選台機率",
            "20B": "（選修）移動小車，讓桿子保持平衡",
            21: "認出手寫數字 0～9",
            22: "看一個字，猜下一個字",
            23: "看前面好幾個字，再猜下一個",
            24: "自己決定前面哪個字比較重要",
            25: "疊很多層，寫出一段字",
        },
    },
];

/** 拆開練習的標題。例: "04 多項式，step size 0.02：y = 3x²" → 編號 04、名稱 多項式、版本 step size 0.02、公式 y = 3x² */
function parseTitle(title) {
    const [, number, name, variant = "", formula = "", seed = ""] =
        title.match(/^(\S+) ([^，：]+)(?:，([^：]+))?(?:：([^（]+))?(?:（(.+)）)?$/) ?? [null, "", title];
    return { number, name, formula, variant: [variant, seed].filter(Boolean).join("，") };
}

/** 同一個編號的練習合成一題。例: 04 有四種 step size, 合成一列、四顆按鈕 */
function groupByNumber(datasets) {
    const lessons = new Map();
    for (const dataset of datasets) {
        const { number, name, formula, variant } = parseTitle(dataset.title);
        if (!lessons.has(number)) {
            lessons.set(number, { number, name, formula, replays: [] });
        }
        lessons.get(number).replays.push({ dataset: dataset.name, variant });
    }
    return [...lessons.values()];
}

function createElement(tag, className, ...children) {
    const element = document.createElement(tag);
    element.className = className;
    element.append(...children);
    return element;
}

function createLink(href, text, className = "") {
    const link = createElement("a", className, text);
    link.href = href;
    return link;
}

/** 每個筆記按鈕都顯示文章標題，讓讀者點開前就知道內容。 */
function createNoteLinks(number, notes) {
    const lessonNotes = notes.filter((note) => note.lesson === number);
    return lessonNotes.map((note) => {
        const link = createLink(`notes/${note.file}`, `筆記：${note.title}`, "note");
        link.title = note.title;
        return link;
    });
}

function createRow({ number, name, formula, replays }, notes) {
    const links = createElement("div", "links");
    for (const { dataset, variant } of replays) {
        // 只有一個版本就寫「重播」, 有好幾個才寫出差在哪裡
        const text = replays.length === 1 ? "重播" : `重播：${variant}`;
        links.append(createLink(`replay.html?data=${encodeURIComponent(dataset)}`, text));
        if (dataset === LEARN_DATASET) {
            links.append(createLink(`replay.html?data=${dataset}&mode=learn`, "單筆學習 · 反向傳播（Backpropagation）", "learn"));
        }
    }
    links.append(...createNoteLinks(number, notes));
    return createElement("li", "",
        createElement("span", "number", number),
        createElement("div", "", createElement("strong", "", name), createElement("span", "formula-text", formula)),
        links);
}

const bandits = [
    { number: "15", page: "bandit.html", title: "三台拉霸機" },
    { number: "15+", page: "bandit-memory.html", title: "讓 AI 學會忘記", anchor: "#game" },
    { number: "16A", page: "bandit-rooms.html", title: "換房間玩拉霸機" },
    { number: "16B", page: "treasure.html", title: "走三步才拿到寶藏" },
    { number: "16C", page: "treasure-fork.html", title: "岔路上選寶藏" },
    { number: "17", page: "ice.html", title: "懸崖邊的冰地" },
    { number: "18A", page: "jump.html", title: "用 Q 表玩跳過障礙" },
    { number: "18B", page: "jump-net.html", title: "讓神經網路取代 Q 表" },
];

function createBanditRow(notes, { number, page, title, anchor = "" }) {
    const links = createElement("div", "links",
        ...createNoteLinks(number, notes),
        createElement("div", "links",
            createLink(page + "?mode=learn" + anchor, "AI 學習", "learn"),
            createLink(page + "?mode=demo" + anchor, "AI 展示")));
    return createElement("li", "", createElement("span", "number", number),
        createElement("div", "", createElement("strong", "", title),
            createElement("span", "formula-text", number === "15" ? "開始前請先讀強化學習前導課。" : "開始前請先讀本題筆記。")), links);
}

const lessonQuestions = {
    "18B+": "神經網路把走過的每一步存起來一起看，成績會不會變穩？",
    "18C": "模型遇到訓練時沒看過的速度，會提早起跳嗎？",
    19: "遊戲加速後，模型能學會提早起跳嗎？",
    "20A": "中獎以後，模型怎麼調整下次選這台的機率？",
    "20B": "桿子突然受到推力，模型能把它扶正嗎？",
};

function createUpcomingRow(number, name, notes) {
    const description = createElement("div", "", createElement("strong", "", name));
    if (lessonQuestions[number]) {
        description.append(createElement("span", "formula-text", lessonQuestions[number]));
    }
    return createElement("li", "upcoming",
        createElement("span", "number", number),
        description,
        createElement("div", "links", createElement("span", "status", "還沒做"), ...createNoteLinks(number, notes)));
}

async function loadJson(path) {
    const response = await fetch(path);
    if (!response.ok) {
        throw new Error(`讀不到 ${path}`);
    }
    return response.json();
}

function restoreScrollPosition(nextLesson) {
    const scrollY = history.state?.lessonListScrollY;
    if (Number.isFinite(scrollY)) {
        window.scrollTo(0, scrollY);
        return;
    }

    const comesFromSite = document.referrer.startsWith(`${location.origin}/`);
    const returnsThroughHistory = performance.getEntriesByType("navigation")[0]?.type === "back_forward";
    if (!comesFromSite && !returnsThroughHistory) {
        return;
    }

    // 頁內的「首頁」會新增一筆瀏覽紀錄，因此要讀取這個分頁上次離開列表的位置。
    try {
        const previousScrollY = sessionStorage.getItem(LESSON_LIST_SCROLL_KEY);
        if (previousScrollY !== null) {
            window.scrollTo(0, Number(previousScrollY));
            return;
        }
    } catch {
        // 瀏覽器停用分頁儲存時，仍可捲到下一題所在的章節。
    }
    nextLesson?.closest("section").scrollIntoView();
}

async function start() {
    const [datasets, notes] = await Promise.all([loadJson("data/index.json"), loadJson("notes/index.json")]);
    const lessons = groupByNumber(datasets);

    const sections = stages.map(({ title, first, last, upcoming }) => {
        // parseInt 讓選看的 07+ 也歸在 07 的階段
        const done = lessons.filter(({ number }) => parseInt(number) >= first && parseInt(number) <= last);
        // 物件會把純數字的編號排到最前面，所以照題號重新排序。例：18C 排在 19 前面，20A 排在 20 後面。
        const waiting = Object.entries(upcoming)
            .filter(([number]) => !done.some((lesson) => lesson.number === number))
            .sort(([left], [right]) => parseInt(left) - parseInt(right) || left.localeCompare(right))
            .sort(([left], [right]) => left.localeCompare(right));
        const range = `${String(first).padStart(2, "0")}～${last}`;
        return createElement("section", "",
            createElement("h2", "", title, createElement("small", "", range)),
            createElement("ul", "lesson-list",
                ...done.map((lesson) => createRow(lesson, notes)),
                ...(first === 15 ? bandits.map((lesson) => createBanditRow(notes, lesson)) : []),
                ...waiting.map(([number, name]) => createUpcomingRow(number, name, notes))));
    });
    const list = document.getElementById("lessons");
    list.replaceChildren(...sections);
    const next = list.querySelector(".upcoming");
    if (next) {
        next.classList.add("next-lesson");
        next.querySelector(".status").textContent = "下一題";
    }

    // 題目列表載入後才有足夠的頁面高度，可以恢復離開首頁時的位置。
    restoreScrollPosition(next);
    window.addEventListener("pagehide", () => {
        const scrollY = window.scrollY;
        history.replaceState({ ...history.state, lessonListScrollY: scrollY }, "");
        try {
            sessionStorage.setItem(LESSON_LIST_SCROLL_KEY, String(scrollY));
        } catch {
            // 瀏覽器停用分頁儲存時，「上一頁」仍可用這筆瀏覽紀錄恢復位置。
        }
    });
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) {
            restoreScrollPosition(next);
        }
    });
}

history.scrollRestoration = "manual";
start().catch((error) => {
    console.error(error);
    document.getElementById("lessons").textContent = `載入失敗：${error.message}`;
});
