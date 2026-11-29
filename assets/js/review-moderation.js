/**
 * review-moderation.js - Client-side pre-validation for product reviews & comments
 * Mirrors Backend ReviewModerationGuard so users receive instant, polite feedback
 * while preserving constructive 1-2 star technical reviews.
 */

export const MAX_REVIEW_LENGTH = 1000;

const ACCENTED_BANNED_PHRASES = [
    'lồn', 'cặc', 'buồi', 'địt', 'đụ', 'đéo', 'đĩ',
    'ngu', 'đồ ngu', 'thằng ngu', 'bọn ngu', 'lũ ngu', 'con ngu',
    'cút', 'xéo', 'chó đẻ', 'óc chó', 'con chó', 'đồ chó', 'thằng chó', 'lũ chó',
    'khốn nạn', 'mất dạy', 'vô học', 'rác rưởi', 'shop rác', 'hàng rác', 'đồ rác',
    'bẩn thỉu', 'đê tiện', 'vô liêm sỉ',
    'lừa đảo', 'treo đầu dê', 'ăn cướp', 'hàng giả', 'hàng nhái', 'hàng dựng', 'hàng lởm'
];

const ACCENT_FREE_BANNED_TOKENS = [
    'dm', 'dkm', 'dmm', 'dcm', 'dcmn', 'djt',
    'vcl', 'vl', 'vkl', 'cl', 'cc', 'clgt', 'ccc', 'cmn', 'cmnr', 'vler', 'vlon',
    'wtf', 'stfu', 'fuck', 'fucking', 'fucker', 'fvck', 'fck', 'bitch', 'asshole',
    'shit', 'bullshit', 'bastard', 'dick', 'pussy', 'cunt', 'scam', 'scammer'
];

const ACCENT_FREE_BANNED_PHRASES = [
    'dit me', 'dit con me', 'du ma', 'du me', 'deo hieu', 'deo ra gi',
    'oc cho', 'cho de', 'thang cho', 'lu cho',
    'thang ngu', 'bon ngu', 'lu ngu',
    'shop ngu', 'nhan vien ngu', 'ky thuat ngu', 'lam an ngu', 'tu van ngu', 'phuc vu ngu',
    'ngu qua', 'ngu lam', 'ngu ngoc', 'ngu dot', 'ngu si', 'ngu xu', 'ngu hoc', 'cuc ngu', 'sieu ngu', 'ngu nhu',
    'khon nan', 'mat day', 'vo hoc', 'vo van hoa', 'rac ruoi', 'shop rac', 'hang rac', 'cua hang rac',
    'lua dao', 'shop lua', 'cua hang lua', 'an cuop', 'treo dau de', 'hang gia', 'hang nhai',
    'dau buoi', 'vai lon', 'vai cac', 'vai ca lon',
    'nhu lon', 'nhu buoi', 'nhu cc', 'nhu cl', 'nhu cut', 'an cut', 'cut ngay', 'bien di'
];

const BLOCKED_COMPETITORS = [
    'cellphones', 'gearvn', 'phong vu', 'phongvu', 'the gioi di dong', 'tgdd',
    'fpt shop', 'fptshop', 'an phat', 'anphat', 'hacom', 'hanoi computer', 'hanoicomputer',
    'nguyen kim', 'dien may xanh', 'shopee', 'lazada', 'tiki', 'sendo', 'tiktok shop',
    'thinkpro', 'laptop88', 'phuc anh', 'phucanh', 'nguyen cong', 'nguyencong', 'hotgear', 'xgear', 'minh an'
];

const EXTERNAL_LINK_RE = /(https?:\/\/|www\.|zalo\.me\/|t\.me\/|bit\.ly\/|tinyurl\.com\/|shopee\.vn|lazada\.vn|tiki\.vn)/i;

function deobfuscatePreservingAccents(input) {
    let s = String(input).normalize('NFC').toLowerCase();
    s = s.replace(/(?<=\p{L})[._*\-~+|/\\^]+(?=\p{L})/gu, '');
    s = s.replace(/(?<!\p{L})(\p{L})(?:\s+\p{L}){2,}(?!\p{L})/gu, (match) => match.replace(/\s+/g, ''));
    s = s.replace(/(.)\1{2,}/gu, '$1');
    return s;
}

function applyLeetspeak(text) {
    let out = '';
    for (let i = 0; i < text.length; i++) {
        let ch = text[i];
        const prevLetter = i > 0 && /\p{L}/u.test(text[i - 1]);
        const nextLetter = i + 1 < text.length && /\p{L}/u.test(text[i + 1]);
        if (prevLetter || nextLetter) {
            if (ch === '0') ch = 'o';
            else if (ch === '1' || ch === '!') ch = 'i';
            else if (ch === '3') ch = 'e';
            else if (ch === '4' || ch === '@') ch = 'a';
            else if (ch === '$') ch = 's';
        }
        out += ch;
    }
    return out;
}

function toUnicodeWords(text) {
    return text.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function toAccentFreeAlnum(text) {
    return text
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .normalize('NFD')
        .replace(/\p{M}+/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function containsAnyWordOrPhrase(spaceText, list) {
    if (!spaceText) return false;
    const padded = ` ${spaceText} `;
    return list.some(item => item && padded.includes(` ${item} `));
}

export function checkReviewCommentClient(rawComment) {
    if (rawComment == null || !String(rawComment).trim()) {
        return {
            valid: false,
            message: 'Nội dung nhận xét quá ngắn hoặc không có ý nghĩa. Vui lòng chia sẻ trải nghiệm thực tế của bạn.'
        };
    }

    const trimmed = String(rawComment).trim();
    if (trimmed.length > MAX_REVIEW_LENGTH) {
        return {
            valid: false,
            message: `Nội dung đánh giá quá dài (tối đa ${MAX_REVIEW_LENGTH} ký tự).`
        };
    }

    if (EXTERNAL_LINK_RE.test(trimmed)) {
        return {
            valid: false,
            message: 'Nội dung đánh giá không được chứa đường dẫn liên kết bên ngoài hoặc tin nhắn rác.'
        };
    }

    const alnumMatches = trimmed.match(/[\p{L}\p{N}]/gu) || [];
    const collapsed = trimmed.replace(/(.)\1{2,}/gu, '$1');
    const collapsedAlnum = collapsed.match(/[\p{L}\p{N}]/gu) || [];
    if (alnumMatches.length < 3 || collapsedAlnum.length < 2) {
        return {
            valid: false,
            message: 'Nội dung nhận xét quá ngắn hoặc không có ý nghĩa. Vui lòng chia sẻ trải nghiệm thực tế của bạn.'
        };
    }

    const deobf = deobfuscatePreservingAccents(trimmed);
    const accentedWords = toUnicodeWords(deobf);
    if (containsAnyWordOrPhrase(accentedWords, ACCENTED_BANNED_PHRASES)) {
        return {
            valid: false,
            message: 'Nội dung đánh giá chứa ngôn từ không phù hợp hoặc mang tính xúc phạm. Vui lòng sử dụng ngôn từ văn minh, lịch sự khi góp ý sản phẩm.'
        };
    }

    const leetFree = toAccentFreeAlnum(applyLeetspeak(deobf));
    const plainFree = toAccentFreeAlnum(deobf);
    if (
        containsAnyWordOrPhrase(leetFree, ACCENT_FREE_BANNED_TOKENS) ||
        containsAnyWordOrPhrase(leetFree, ACCENT_FREE_BANNED_PHRASES) ||
        containsAnyWordOrPhrase(plainFree, ACCENT_FREE_BANNED_TOKENS) ||
        containsAnyWordOrPhrase(plainFree, ACCENT_FREE_BANNED_PHRASES)
    ) {
        return {
            valid: false,
            message: 'Nội dung đánh giá chứa ngôn từ không phù hợp hoặc mang tính xúc phạm. Vui lòng sử dụng ngôn từ văn minh, lịch sự khi góp ý sản phẩm.'
        };
    }

    if (containsAnyWordOrPhrase(plainFree, BLOCKED_COMPETITORS)) {
        return {
            valid: false,
            message: 'Nội dung đánh giá không được chứa nội dung quảng cáo hoặc nhắc đến đơn vị bán lẻ khác.'
        };
    }

    return { valid: true, message: '' };
}
