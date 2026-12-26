import {test} from "node:test";
import assert from "node:assert/strict";
import {academyNeeds,prospect,renewalQuote} from "../src/modules/careers/seasons";
test("renovação tem taxa, reajuste e prazo previsíveis; veteranos e contratos longos não renovam",()=>{
  const p={salary:5000,age:25,retirementPlanned:false,contractUntil:3};
  assert.equal(renewalQuote(p,1),null);
  assert.deepEqual(renewalQuote(p,2),{salary:5500,fee:15000,contractUntil:4});
  assert.equal(renewalQuote({...p,age:36},2),null);
  assert.equal(renewalQuote({...p,retirementPlanned:true},2),null);
});
test("base recompõe todas as posições e gera jovens determinísticos",()=>{
  const needs=academyNeeds([]);
  assert.equal(needs.length,16);
  assert.equal(needs.filter(p=>p==="DEFENDER").length,5);
  const p=prospect("club",2,0,"FORWARD");
  assert.deepEqual(p,prospect("club",2,0,"FORWARD"));
  assert.ok(p.age>=18&&p.age<=20&&p.potential>=75);
  assert.equal(p.contractUntil,4);
  assert.equal(p.joinedSeason,2);
});
