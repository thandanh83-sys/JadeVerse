import test from 'node:test';
import assert from 'node:assert/strict';
import {binarySearch,interpolationSearch,jumpSearch,SparseTableRMQ,FenwickTree,lowestSetBitIndex32,popcount32,zAlgorithm} from '../js/ai/algorithms/deterministic.js';
test('sorted-array search variants handle found and missing values',()=>{
 const a=[-5,-2,0,4,9,13,20,28,31];assert.equal(binarySearch(a,13),5);assert.equal(interpolationSearch(a,13),5);assert.equal(jumpSearch(a,13),5);
 assert.equal(binarySearch(a,7),-1);assert.equal(interpolationSearch([],1),-1);assert.ok(jumpSearch([4,4,4,4],4)>=0);
});
test('Sparse Table computes static range minimum and maximum',()=>{
 const t=new SparseTableRMQ([7,2,9,-1,5,3]);assert.equal(t.queryMin(1,4),-1);assert.equal(t.queryMax(1,4),9);assert.throws(()=>t.queryMin(-1,2),/range/);
});
test('Fenwick Tree computes prefixes and ranges after update',()=>{
 const t=new FenwickTree([1,2,3,4,5]);assert.equal(t.prefixSum(3),6);assert.equal(t.rangeSum(2,4),9);t.add(3,7);assert.equal(t.prefixSum(3),13);
});
test('De Bruijn and SWAR return exact 32-bit bit counts and positions',()=>{
 assert.equal(lowestSetBitIndex32(0),-1);assert.equal(lowestSetBitIndex32(0x80000000),31);assert.equal(lowestSetBitIndex32(0b101000),3);
 assert.equal(popcount32(0xffffffff),32);assert.equal(popcount32(0b101010),3);
});
test('Z algorithm returns prefix matches over Unicode code points',()=>{
 assert.deepEqual(zAlgorithm('aaaaa'),[5,4,3,2,1]);assert.deepEqual(zAlgorithm('ááá'),[3,2,1]);
});
