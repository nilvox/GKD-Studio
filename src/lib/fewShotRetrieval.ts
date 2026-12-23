/**
 * 方案 B：基于真机真值库的 Few-Shot / RAG 检索。
 *
 * 把目标控件和它的局部上下文抽成离散特征 token，用加权余弦在官方真值库里找最相似的
 * 历史案例，拼成 few-shot prompt 交给大模型仿写。不依赖向量数据库和网络，纯本地计算。
 *
 * @see .scratch/dataset-crawler/clean_dataset.py 生成 fewshot_library.jsonl 的同一套特征
 */

export { ANCHOR_WORDS } from "./fewShotTypes";
export { shortClassName, buildFeatureTokens, featureSimilarity, retrieveFewShot } from "./fewShotRetrievalCore";
export { buildFewShotPrompt, formatFewShotExamples, buildQueryFromSnapshot } from "./fewShotPrompt";
export { getDistilledFewShotLibrary, retrieveOnDeviceFewShot } from "./fewShotOnDevice";
export type { FewShotTarget, FewShotNodeBrief, FewShotContext, FewShotRecord, FewShotQuery, FewShotHit } from "./fewShotTypes";
