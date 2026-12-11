/**
 * ==========================================================
 * VĂN HIẾN — TRANSLATION AGENT (compatibility capability)
 * ==========================================================
 *
 * Mộc nhận diện và định tuyến yêu cầu chuyển ngữ, nhưng website hiện
 * không có bộ dịch offline đã kiểm chứng hoặc corpus song ngữ đáng tin cậy.
 * Vì vậy module này giữ nguyên API cũ và báo trạng thái giới hạn; tuyệt đối
 * không tạo pseudo-English hoặc gọi dịch vụ suy luận từ xa.
 */

export const TranslationCapability = {
    async translate(input) {
        if (typeof input !== 'string' || !input.trim()) {
            return {
                answer: 'Bạn muốn dịch nội dung nào?',
                source: 'translation',
                meta: []
            };
        }

        return {
            answer: 'Mộc đã nhận yêu cầu chuyển ngữ, nhưng hiện chưa có bộ máy dịch offline hoặc kho dữ liệu song ngữ đã được kiểm chứng. Vì vậy, Mộc không tạo ra một bản dịch giả.',
            detail: 'Năng lực chuyển ngữ hiện ở trạng thái giới hạn. Hệ thống vẫn nhận diện được yêu cầu, nhưng chưa cung cấp bản dịch thực.',
            source: 'capability-limited',
            status: 'limited',
            meta: []
        };
    }
};

TranslationCapability.capabilityInfo = {
    key: 'translation',
    name: 'Chuyển ngữ (giới hạn)',
    description: 'Nhận diện yêu cầu chuyển ngữ; chưa có bộ máy dịch offline hoặc dữ liệu song ngữ đã kiểm chứng.',
    status: 'limited',
    capabilities: {
        'translate-work': 'translate'
    },
    canRead: [],
    canDelegate: [],
    intentPatterns: {
        'translate-work': ['dich', 'translate', 'chuyen ngu', 'dich thuat', 'sang tieng anh', 'sang tieng viet']
    }
};
