import test from 'node:test';
import assert from 'node:assert/strict';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { DataHub } from '../js/network/data-hub.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';

test('RAG passes resolved conversation context into Native Mộc', async () => {
    const engine=new RagEngine();
    engine.retrieve=async query=>({records:[{id:'work-a',title:'Truyện A',type:'tinh-hoa',data:{title:'Truyện A',desc:'Hồ sơ thử nghiệm.'}}]});
    let received=null;
    engine.moc={answer:(question,records,context)=>{received={question,records,context};return {
        answer:'Truyện A [work-a]. Hồ sơ thử nghiệm.',source:'moc-native-grounded',meta:[],evidenceIds:['work-a']
    };}};
    const result=await engine.ask('Ý nghĩa nhan đề của tác phẩm này?',{
        resolveConversationContext:()=>({retrievalQuery:'Truyện A Ý nghĩa nhan đề',targetEntity:{id:'work-a',name:'Truyện A'},conversationContext:'Follow-up'})
    });
    assert.equal(result.source,'moc-native-grounded');
    assert.equal(received.context.targetEntity.id,'work-a');
    assert.equal(received.question,'Ý nghĩa nhan đề của tác phẩm này?');
});

test('RAG prefers full metadata content over a short search excerpt', async () => {
    const original = {
        search: DataHub.search,
        getMetadata: DataHub.getMetadata,
        getDetail: DataHub.getDetail
    };
    DataHub.search = async () => [{
        id: 'work-rag-content',
        title: 'Truyện A',
        type: 'tinh-hoa',
        content: 'Đoạn mô tả ngắn.'
    }];
    DataHub.getMetadata = () => ({
        data: { title: 'Truyện A', content: 'Toàn văn gốc đầy đủ để đối chiếu.' }
    });
    DataHub.getDetail = async () => ({});
    try {
        const result = await new RagEngine().retrieve('Truyện A');
        assert.equal(result.records[0].content, 'Toàn văn gốc đầy đủ để đối chiếu.');
    } finally {
        Object.assign(DataHub, original);
        DataHub.clearCache();
    }
});

test('RAG reports retrieval failures separately from an empty search result', async () => {
    const originalSearch = DataHub.search;
    DataHub.search = async () => { throw new Error('DataHub unavailable'); };
    try {
        const result = await new RagEngine().ask('Tra cứu Truyện A');
        assert.equal(result.source, 'moc-rag-error');
        assert.match(result.detail, /DataHub unavailable/);
    } finally {
        DataHub.search = originalSearch;
    }
});

test('RagEngine.isQuestion reuses the intent already parsed by Mộc', () => {
    const originalParse = SmartInputParser.parse;
    SmartInputParser.parse = () => {
        throw new Error('RAG must not parse the same request a second time.');
    };
    try {
        assert.equal(RagEngine.isQuestion('Tác phẩm thời nhà Lê', {
            intent: 'find-works-by-era',
            isFactoid: false,
            isDeepQuery: false
        }), false);
    } finally {
        SmartInputParser.parse = originalParse;
    }
});
