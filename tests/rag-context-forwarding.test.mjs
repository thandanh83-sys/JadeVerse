import test from 'node:test';
import assert from 'node:assert/strict';
import { RagEngine } from '../js/runtime/rag-engine.js';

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
