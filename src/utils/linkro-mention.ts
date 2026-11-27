export function isLinkroMention(content: string): boolean {
    return /(?<![\p{L}\p{N}_])@(?:링크로|linkro)/iu.test(content);
}
