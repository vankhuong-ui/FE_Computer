import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, RotateCcw, Send, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { CONFIG } from '../../lib/config.js';
import { formatChatMarkdown } from '../../lib/chat-markdown.js';

const QUICK_PROMPTS = [
    'Laptop dưới 15 triệu',
    'Máy chơi Valorant / PUBG mượt',
    'Chính sách bảo hành',
    'Đặt lịch sửa máy'
];

const PRODUCT_QUICK_PROMPTS = [
    'Máy này đáp ứng tốt nhu cầu nào?',
    'Máy này chơi game hay làm đồ họa ổn không?',
    'Máy này còn hàng không?',
    'Bảo hành máy này bao lâu?'
];

const WELCOME_MESSAGE = 'Chào bạn! Cần tư vấn cấu hình theo nhu cầu học tập, làm việc, đồ họa hay chơi game cứ nhắn mình nhé.';

function nowTimeStr() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getSessionId(forceNew = false) {
    let sid = !forceNew ? sessionStorage.getItem('hk_chat_session_id') : null;
    if (!sid) {
        sid = 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
        sessionStorage.setItem('hk_chat_session_id', sid);
    }
    return sid;
}

export function ChatWidget() {
    const navigate = useNavigate();
    const [isOpen, setIsOpen] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [inputVal, setInputVal] = useState('');
    const [productContext, setProductContext] = useState(null);
    const [messages, setMessages] = useState(() => {
        try {
            const saved = JSON.parse(sessionStorage.getItem('hk_chat_messages') || 'null');
            if (Array.isArray(saved) && saved.length) return saved;
        } catch (_) {}
        return [{ role: 'assistant', text: WELCOME_MESSAGE, time: nowTimeStr() }];
    });
    const bodyRef = useRef(null);

    useEffect(() => {
        try {
            sessionStorage.setItem('hk_chat_messages', JSON.stringify(messages.slice(-50)));
        } catch (_) {}
        if (bodyRef.current) {
            bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
        }
    }, [messages, isOpen, isSending]);

    const sendMessage = async (textOverride, prodOverride) => {
        const cleanText = String(textOverride ?? inputVal).trim();
        if (!cleanText || isSending) return;

        const ctxProd = prodOverride !== undefined ? prodOverride : productContext;
        setInputVal('');
        setMessages((prev) => [...prev, { role: 'user', text: cleanText, time: nowTimeStr() }]);
        setIsSending(true);

        try {
            const payload = {
                message: cleanText,
                sessionId: getSessionId(false)
            };
            if (ctxProd?.id) payload.productId = Number(ctxProd.id);

            const res = await api.post(CONFIG.ENDPOINTS.CHAT_AI.SEND, payload);
            const reply = typeof res === 'string'
                ? res
                : (res?.reply || res?.message || res?.answer || 'Xin lỗi, mình chưa thể xử lý câu hỏi này lúc này.');
            setMessages((prev) => [...prev, { role: 'assistant', text: reply, time: nowTimeStr() }]);
        } catch (err) {
            setMessages((prev) => [...prev, {
                role: 'assistant',
                text: err.message || 'Hiện không thể kết nối trợ lý AI. Vui lòng thử lại sau ít phút.',
                time: nowTimeStr()
            }]);
        } finally {
            setIsSending(false);
        }
    };

    const sendMessageRef = useRef(sendMessage);
    sendMessageRef.current = sendMessage;

    useEffect(() => {
        const onChatOpen = (e) => {
            const prod = e.detail?.product || null;
            const autoMsg = e.detail?.message || '';
            if (prod) setProductContext(prod);
            setIsOpen(true);
            if (autoMsg) {
                sendMessageRef.current(autoMsg, prod);
            }
        };
        const onChatCtx = (e) => {
            setProductContext(e.detail || null);
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setIsOpen(false);
        };
        window.addEventListener('hk:chat-open', onChatOpen);
        window.addEventListener('hk:chat-context', onChatCtx);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('hk:chat-open', onChatOpen);
            window.removeEventListener('hk:chat-context', onChatCtx);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, []);

    const handleReset = () => {
        getSessionId(true);
        setMessages([{ role: 'assistant', text: WELCOME_MESSAGE, time: nowTimeStr() }]);
    };

    const handleMessageBodyClick = (e) => {
        const anchor = e.target.closest('a[data-spa-link="true"]');
        if (!anchor) return;
        const href = anchor.getAttribute('href') || '';
        if (href.startsWith('/')) {
            e.preventDefault();
            setIsOpen(false);
            navigate(href);
        } else if (href.startsWith('detailproductuser.html') || href.startsWith('index.html')) {
            e.preventDefault();
            setIsOpen(false);
            navigate('/' + href);
        }
    };

    const prompts = productContext?.id ? PRODUCT_QUICK_PROMPTS : QUICK_PROMPTS;

    return (
        <div id="gemini-chat-widget">
            {!isOpen && (
                <button
                    type="button"
                    className="ai-fab"
                    aria-label="Mở trợ lý tư vấn sản phẩm"
                    onClick={() => setIsOpen(true)}
                    style={{
                        position: 'fixed',
                        bottom: 20,
                        right: 20,
                        height: 44,
                        padding: '0 16px',
                        background: 'var(--brand-blue)',
                        color: 'var(--text-inverse)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: 'var(--radius-pill)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                        zIndex: 950,
                        boxShadow: 'var(--shadow-hover)'
                    }}
                >
                    <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />
                    <span>Tư vấn sản phẩm</span>
                </button>
            )}

            {isOpen && (
                <div
                    role="dialog"
                    aria-label="Trợ lý tư vấn sản phẩm HK COMPUTER"
                    style={{
                        position: 'fixed',
                        bottom: 20,
                        right: 20,
                        width: 'min(380px, calc(100vw - 24px))',
                        height: 'min(540px, calc(100dvh - 100px))',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-lg)',
                        boxShadow: 'var(--shadow-modal)',
                        zIndex: 960,
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden'
                    }}
                >
                    <div style={{
                        padding: '12px 16px',
                        background: 'var(--brand-blue)',
                        color: 'var(--text-inverse)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8
                    }}>
                        <div>
                            <div style={{ fontSize: 14, fontWeight: 700 }}>Tư vấn sản phẩm HK COMPUTER</div>
                            <div style={{ fontSize: 11, opacity: 0.9 }}>Hỗ trợ chọn máy, bảo hành &amp; sửa chữa</div>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                            <button type="button" onClick={handleReset} title="Bắt đầu hội thoại mới" aria-label="Bắt đầu hội thoại mới" style={{ background: 'rgba(255,255,255,0.16)', border: 'none', color: '#fff', width: 32, height: 32, borderRadius: 8, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                <RotateCcw size={15} />
                            </button>
                            <button type="button" onClick={() => setIsOpen(false)} title="Đóng" aria-label="Đóng chat" style={{ background: 'rgba(255,255,255,0.16)', border: 'none', color: '#fff', width: 32, height: 32, borderRadius: 8, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                <X size={16} />
                            </button>
                        </div>
                    </div>

                    {productContext?.id && (
                        <div style={{
                            padding: '8px 12px',
                            background: 'var(--brand-blue-soft)',
                            borderBottom: '1px solid var(--border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            fontSize: 12
                        }}>
                            <span style={{ color: 'var(--brand-blue-dark)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                Đang hỏi về: {productContext.name}
                            </span>
                            <button type="button" onClick={() => setProductContext(null)} aria-label="Bỏ chọn sản phẩm" style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 14 }}>×</button>
                        </div>
                    )}

                    <div
                        ref={bodyRef}
                        onClick={handleMessageBodyClick}
                        style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--canvas)' }}
                    >
                        {messages.map((m, idx) => (
                            <div
                                key={idx}
                                style={{
                                    alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                                    maxWidth: '86%',
                                    padding: '10px 12px',
                                    borderRadius: 12,
                                    background: m.role === 'user' ? 'var(--brand-blue)' : 'var(--surface)',
                                    color: m.role === 'user' ? 'var(--text-inverse)' : 'var(--text-primary)',
                                    border: m.role === 'user' ? 'none' : '1px solid var(--border)',
                                    fontSize: 13,
                                    lineHeight: 1.5,
                                    whiteSpace: 'pre-wrap'
                                }}
                            >
                                {m.role === 'assistant' ? (
                                    <div dangerouslySetInnerHTML={{ __html: formatChatMarkdown(m.text) }} />
                                ) : (
                                    <div>{m.text}</div>
                                )}
                                <div style={{ fontSize: 10, opacity: 0.7, marginTop: 4, textAlign: 'right' }}>{m.time}</div>
                            </div>
                        ))}
                        {isSending && (
                            <div style={{ alignSelf: 'flex-start', padding: '8px 12px', borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 12, color: 'var(--text-secondary)' }}>
                                Đang trả lời...
                            </div>
                        )}
                    </div>

                    <div style={{ padding: '8px 12px', borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: 6, flexWrap: 'wrap', background: 'var(--surface)' }}>
                        {prompts.map((promptText) => (
                            <button
                                key={promptText}
                                type="button"
                                disabled={isSending}
                                onClick={() => sendMessage(promptText)}
                                style={{
                                    padding: '4px 10px',
                                    borderRadius: 'var(--radius-pill)',
                                    border: '1px solid var(--border)',
                                    background: 'var(--surface-subtle)',
                                    color: 'var(--text-primary)',
                                    fontSize: 11.5,
                                    cursor: 'pointer'
                                }}
                            >
                                {promptText}
                            </button>
                        ))}
                    </div>

                    <form
                        onSubmit={(e) => { e.preventDefault(); sendMessage(); }}
                        style={{ display: 'flex', gap: 8, padding: 12, borderTop: '1px solid var(--border)', background: 'var(--surface)' }}
                    >
                        <input
                            type="text"
                            className="input"
                            aria-label="Nhập câu hỏi tư vấn"
                            placeholder="Nhập câu hỏi tư vấn..."
                            value={inputVal}
                            onChange={(e) => setInputVal(e.target.value)}
                            disabled={isSending}
                            style={{ flex: 1, minHeight: 40 }}
                        />
                        <button type="submit" disabled={isSending || !inputVal.trim()} className="btn btn-primary" aria-label="Gửi tin nhắn" style={{ minWidth: 44, height: 40, padding: '0 12px' }}>
                            <Send size={16} />
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}
