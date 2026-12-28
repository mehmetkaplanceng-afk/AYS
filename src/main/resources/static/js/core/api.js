export const session = { onExpired: null };

/** fields: alan adı -> mesaj. uncertain: istek sunucuya ulaşmış olabilir ama yanıt gelmedi. */
export class ApiError extends Error {
    constructor(message, { status = 0, fields = null, uncertain = false } = {}) {
        super(message);
        Object.assign(this, { status, fields, uncertain });
    }
}

export async function api(method, endpoint, body) {
    let response;
    let text;
    try {
        response = await fetch(endpoint, {
            method,
            headers: body ? { 'Content-Type': 'application/json' } : {},
            body: body && JSON.stringify(body)
        });
        text = await response.text();
    } catch (_) {
        throw new ApiError('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.', { uncertain: method !== 'GET' });
    }

    let data = {};
    try {
        data = JSON.parse(text || '{}');
    } catch (_) {
        // JSON olmayan yanıt; hata durumunda aşağıdaki genel mesaj gösterilir.
    }
    if (response.ok) return data;
    if (response.status === 401) session.onExpired?.();
    throw new ApiError(data.message || 'İşlem gerçekleştirilemedi. Lütfen tekrar deneyin.',
        { status: response.status, fields: data.fields || null });
}
