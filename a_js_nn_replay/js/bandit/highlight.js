// 只標示這段教學用到的語法。程式與註解分開排，窄螢幕可將註解放到下一行。
export function highlight(source) {
    const line = document.createElement("span");
    line.className = "statement";
    const pattern = /\b(record|class|new|for|while|if|else|return|null)\b|\b(void|int|double|boolean|Double|String|Stats|Step|Random|List|Map)\b((?:\[\])*)|\b(\d+(?:\.\d+)?)\b|([a-zA-Z]+)(?=\()|(\+\+|\+=|<|=|\/)/g;
    let start = 0;
    for (const match of source.matchAll(pattern)) {
        const token = document.createElement("span");
        token.className = match[1] ? "keyword" : match[2] ? "type" : match[4] ? "number" : match[5] ? "function" : "operator";
        token.textContent = match[0];
        line.append(source.slice(start, match.index), token);
        start = match.index + match[0].length;
    }
    line.append(source.slice(start));
    return line;
}
