/** buildingId: isteklerin hangi apartman için yapıldığı. */
export const session = { onExpired: null, buildingId: null };

/** fields: alan adı -> mesaj. uncertain: istek sunucuya ulaşmış olabilir ama yanıt gelmedi. */
export class ApiError extends Error {
    constructor(message, { status = 0, fields = null, uncertain = false } = {}) {
        super(message);
        Object.assign(this, { status, fields, uncertain });
    }
}

const headersFor = buildingId => buildingId ? { 'X-Building-Id': buildingId } : {};

export async function api(method, endpoint, body, { buildingId = session.buildingId } = {}) {
    const isFile = body instanceof FormData;
    let response;
    let text;
    try {
        response = await fetch(endpoint, {
            method,
            headers: { ...headersFor(buildingId), ...(body && !isFile && { 'Content-Type': 'application/json' }) },
            body: isFile ? body : body && JSON.stringify(body)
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

/** Belgeyi indirir. Apartman bilgisi başlıkta gittiği için düz bağlantı kullanılamaz. */
export async function downloadFile(endpoint, fileName) {
    let response;
    try {
        response = await fetch(endpoint, { headers: headersFor(session.buildingId) });
    } catch (_) {
        throw new ApiError('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.');
    }
    if (response.status === 401) session.onExpired?.();
    if (!response.ok) throw new ApiError('Belge indirilemedi. Listeyi yenileyip tekrar deneyin.', { status: response.status });
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
