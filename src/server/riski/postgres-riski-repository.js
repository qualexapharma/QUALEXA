/**
 * QUALEXA Q-RISKI — PostgreSQL repository.
 * All reads/writes are scoped to the authenticated actor's company.
 */
const clean = value => String(value ?? "").trim();
  // uuid: explique le rôle de cette fonction et les données qu'elle traite.
const uuid = () => globalThis.crypto.randomUUID();
  // requireActor: explique le rôle de cette fonction et les données qu'elle traite.
function requireActor(actor) {
  if (!actor?.userId || !actor?.companyId || actor.active === false) throw new Error("QRI_AUTHENTICATED_COMPANY_ACTOR_REQUIRED");
  return { userId:String(actor.userId), companyId:String(actor.companyId) };
}
  // assertPool: explique le rôle de cette fonction et les données qu'elle traite.
function assertPool(pool) {
  if (!pool || typeof pool.query !== "function" || typeof pool.connect !== "function") throw new TypeError("QRI_PG_POOL_REQUIRED");
}
  // function: explique le rôle de cette fonction et les données qu'elle traite.
async function transaction(pool, work) {
  const client = await pool.connect();
  try { await client.query("BEGIN"); const result = await work(client); await client.query("COMMIT"); return result; }
  // catch: explique le rôle de cette fonction et les données qu'elle traite.
  catch (error) { try { await client.query("ROLLBACK"); } catch {} throw error; }
  finally { client.release(); }
}
const ANALYSIS_SELECT = `SELECT a.*, u.full_name AS owner_name
 FROM public.qri_analyses a JOIN public.users u ON u.id=a.owner_user_id`;
  // createPostgresRiskiRepository: explique le rôle de cette fonction et les données qu'elle traite.
export function createPostgresRiskiRepository({pool,getAuthenticatedActor}={}) {
  assertPool(pool);
  if (typeof getAuthenticatedActor !== "function") throw new TypeError("QRI_AUTH_SESSION_RESOLVER_REQUIRED");
  // function: explique le rôle de cette fonction et les données qu'elle traite.
  async function actor(client) { return requireActor(await getAuthenticatedActor({client})); }
  // function: explique le rôle de cette fonction et les données qu'elle traite.
  async function findAnalysis(client, id, companyId, lock=false) {
    const result = await client.query("SELECT * FROM public.qri_analyses WHERE id=$1 AND company_id=$2"+(lock?" FOR UPDATE":""),[id,companyId]);
    return result.rows[0] || null;
  }
  // function: explique le rôle de cette fonction et les données qu'elle traite.
  async function audit(client, analysisId, actorId, eventType, entityType, entityId, afterData=null, reason="") {
    await client.query(
      "INSERT INTO public.qri_audit_events(analysis_id,actor_user_id,event_type,entity_type,entity_id,reason,after_data) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)",
      [analysisId,actorId,eventType,entityType,String(entityId),clean(reason),afterData?JSON.stringify(afterData):null]
    );
  }
  return Object.freeze({
  // list: explique le rôle de cette fonction et les données qu'elle traite.
    async list({filters={}}={}) {
      const who=requireActor(await getAuthenticatedActor({}));
      const values=[who.companyId], clauses=["a.company_id=$1"];
  // if: explique le rôle de cette fonction et les données qu'elle traite.
      if (filters.status) { values.push(filters.status); clauses.push("a.status=$"+values.length); }
  // if: explique le rôle de cette fonction et les données qu'elle traite.
      if (filters.method) { values.push(filters.method); clauses.push("a.method=$"+values.length); }
  // if: explique le rôle de cette fonction et les données qu'elle traite.
      if (filters.query) { values.push("%"+clean(filters.query)+"%"); clauses.push("(a.title ILIKE $"+values.length+" OR a.analysis_number ILIKE $"+values.length+")"); }
      const result=await pool.query(ANALYSIS_SELECT+" WHERE "+clauses.join(" AND ")+" ORDER BY a.updated_at DESC LIMIT 200",values);
      return result.rows;
    },
  // get: explique le rôle de cette fonction et les données qu'elle traite.
    async get({analysisId}) {
      const who=requireActor(await getAuthenticatedActor({}));
      const analysis=await pool.query(ANALYSIS_SELECT+" WHERE a.id=$1 AND a.company_id=$2",[analysisId,who.companyId]);
      if(!analysis.rows[0]) throw new Error("QRI_ANALYSIS_NOT_FOUND");
      const risks=await pool.query("SELECT * FROM public.qri_risk_items WHERE analysis_id=$1 ORDER BY sort_order,created_at",[analysisId]);
  // actions: explique le rôle de cette fonction et les données qu'elle traite.
      const actions=risks.rows.length?await pool.query("SELECT * FROM public.qri_control_actions WHERE risk_item_id=ANY($1::uuid[]) ORDER BY created_at",[risks.rows.map(row=>row.id)]):{rows:[]};
      return {...analysis.rows[0],risks:risks.rows.map(risk=>({...risk,actions:actions.rows.filter(action=>action.risk_item_id===risk.id)}))};
    },
  // create: explique le rôle de cette fonction et les données qu'elle traite.
    async create({input}) {
      const who=requireActor(await getAuthenticatedActor({}));
      return transaction(pool,async client=>{
        const year=new Date().getUTCFullYear();
        const counter=await client.query(
          "INSERT INTO public.qri_analysis_counters(company_id,analysis_year,last_number) VALUES($1,$2,1) ON CONFLICT(company_id,analysis_year) DO UPDATE SET last_number=public.qri_analysis_counters.last_number+1 RETURNING last_number",
          [who.companyId,year]
        );
        const number="QR-"+year+"-"+String(counter.rows[0].last_number).padStart(4,"0");
        const id=uuid();
        const result=await client.query(
          `INSERT INTO public.qri_analyses(id,company_id,structure_id,analysis_number,title,objective,scope,process_name,department,method,owner_user_id,team,reference_documents)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb) RETURNING *`,
          [id,who.companyId,input.structureId||null,number,clean(input.title),clean(input.objective),clean(input.scope),clean(input.processName),clean(input.department),input.method,who.userId,JSON.stringify(input.team||[]),JSON.stringify(input.referenceDocuments||[])]
        );
        await audit(client,id,who.userId,"ANALYSIS_CREATED","analysis",id,result.rows[0]);
        return result.rows[0];
      });
    },
  // update: explique le rôle de cette fonction et les données qu'elle traite.
    async update({analysisId,input}) {
      const who=requireActor(await getAuthenticatedActor({}));
      return transaction(pool,async client=>{
        const before=await findAnalysis(client,analysisId,who.companyId,true);
        if(!before) throw new Error("QRI_ANALYSIS_NOT_FOUND");
        if(before.status!=="draft") throw new Error("QRI_ONLY_DRAFT_ANALYSIS_EDITABLE");
  // count: explique le rôle de cette fonction et les données qu'elle traite.
        if(before.method!==input.method){const count=await client.query("SELECT COUNT(*)::int AS total FROM public.qri_risk_items WHERE analysis_id=$1",[analysisId]);if(count.rows[0].total>0)throw new Error("QRI_METHOD_LOCKED_AFTER_RISK_CREATION");}
        const result=await client.query(
          `UPDATE public.qri_analyses SET title=$3,objective=$4,scope=$5,process_name=$6,department=$7,method=$8,structure_id=$9,team=$10::jsonb,reference_documents=$11::jsonb,updated_at=NOW()
           WHERE id=$1 AND company_id=$2 RETURNING *`,
          [analysisId,who.companyId,clean(input.title),clean(input.objective),clean(input.scope),clean(input.processName),clean(input.department),input.method,input.structureId||null,JSON.stringify(input.team||[]),JSON.stringify(input.referenceDocuments||[])]
        );
        await audit(client,analysisId,who.userId,"ANALYSIS_UPDATED","analysis",analysisId,result.rows[0]);
        return result.rows[0];
      });
    },
  // transitionStatus: explique le rôle de cette fonction et les données qu'elle traite.
    async transitionStatus({analysisId,nextStatus,comment=""}) {
      const who=requireActor(await getAuthenticatedActor({}));
      return transaction(pool,async client=>{
        const before=await findAnalysis(client,analysisId,who.companyId,true);
        if(!before) throw new Error("QRI_ANALYSIS_NOT_FOUND");
        const allowed={draft:["in_review"],in_review:["approved","draft"],approved:["closed"],closed:[],archived:[]};
        if(!allowed[before.status]?.includes(nextStatus))throw new Error("QRI_WORKFLOW_TRANSITION_NOT_ALLOWED");
        let result;
  // if: explique le rôle de cette fonction et les données qu'elle traite.
        if(nextStatus==="in_review"){
          const count=await client.query("SELECT COUNT(*)::int AS total FROM public.qri_risk_items WHERE analysis_id=$1",[analysisId]);
          if(count.rows[0].total<1)throw new Error("QRI_WORKFLOW_REQUIRES_AT_LEAST_ONE_RISK");
          result=await client.query("UPDATE public.qri_analyses SET status='in_review',submitted_at=NOW(),submitted_by=$3,workflow_comment=$4,updated_at=NOW() WHERE id=$1 AND company_id=$2 AND status='draft' RETURNING *",[analysisId,who.companyId,who.userId,clean(comment)]);
        }else if(nextStatus==="approved"){
          result=await client.query("UPDATE public.qri_analyses SET status='approved',approved_at=NOW(),approved_by=$3,workflow_comment=$4,updated_at=NOW() WHERE id=$1 AND company_id=$2 AND status='in_review' RETURNING *",[analysisId,who.companyId,who.userId,clean(comment)]);
        }else if(nextStatus==="draft"){
          result=await client.query("UPDATE public.qri_analyses SET status='draft',workflow_comment=$3,updated_at=NOW() WHERE id=$1 AND company_id=$2 AND status='in_review' RETURNING *",[analysisId,who.companyId,clean(comment)]);
        }else if(nextStatus==="closed"){
          result=await client.query("UPDATE public.qri_analyses SET status='closed',closed_at=NOW(),closed_by=$3,workflow_comment=$4,updated_at=NOW() WHERE id=$1 AND company_id=$2 AND status='approved' RETURNING *",[analysisId,who.companyId,who.userId,clean(comment)]);
        }else{
          throw new Error("QRI_WORKFLOW_TRANSITION_NOT_ALLOWED");
        }
        if(!result.rows[0])throw new Error("QRI_WORKFLOW_TRANSITION_NOT_ALLOWED");
        await audit(client,analysisId,who.userId,"ANALYSIS_STATUS_CHANGED","analysis",analysisId,result.rows[0],comment);
        return result.rows[0];
      });
    },
  // archive: explique le rôle de cette fonction et les données qu'elle traite.
    async archive({analysisId,reason}) {
      const who=requireActor(await getAuthenticatedActor({}));
      return transaction(pool,async client=>{
        const before=await findAnalysis(client,analysisId,who.companyId,true);
        if(!before) throw new Error("QRI_ANALYSIS_NOT_FOUND");
        if(!clean(reason)) throw new Error("QRI_ARCHIVE_REASON_REQUIRED");
        const result=await client.query("UPDATE public.qri_analyses SET status='archived',updated_at=NOW() WHERE id=$1 RETURNING *",[analysisId]);
        await audit(client,analysisId,who.userId,"ANALYSIS_ARCHIVED","analysis",analysisId,result.rows[0],reason);
        return result.rows[0];
      });
    },
  // addRisk: explique le rôle de cette fonction et les données qu'elle traite.
    async addRisk({analysisId,input}) {
      const who=requireActor(await getAuthenticatedActor({}));
      return transaction(pool,async client=>{
        const analysis=await findAnalysis(client,analysisId,who.companyId,true);
        if(!analysis) throw new Error("QRI_ANALYSIS_NOT_FOUND");
        if(analysis.status!=="draft") throw new Error("QRI_ONLY_DRAFT_ANALYSIS_EDITABLE");
        if(input.method && input.method!==analysis.method) throw new Error("QRI_ANALYSIS_METHOD_MISMATCH");
        const extended=input.extendedDetails||{};
        const result=await client.query(
          `INSERT INTO public.qri_risk_items(analysis_id,sort_order,process_step,function_or_element,failure_mode,causes,effects,existing_prevention,existing_detection,severity,occurrence,detectability,severity_rationale,occurrence_rationale,detectability_rationale,extended_details)
           VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb) RETURNING *`,
          [analysisId,Number(input.sortOrder)||0,clean(input.processStep),clean(input.functionOrElement),clean(input.failureMode),JSON.stringify(input.causes||[]),JSON.stringify(input.effects||[]),clean(input.existingPrevention),clean(input.existingDetection),input.severity,input.occurrence,input.detectability,clean(input.severityRationale),clean(input.occurrenceRationale),clean(input.detectabilityRationale),JSON.stringify(extended)]
        );
        await audit(client,analysisId,who.userId,"RISK_CREATED","risk",result.rows[0].id,result.rows[0]);
        return result.rows[0];
      });
    },
  // addAction: explique le rôle de cette fonction et les données qu'elle traite.
    async addAction({analysisId,riskId,input}) {
      if(!clean(input.description))throw new Error("QRI_ACTION_DESCRIPTION_REQUIRED");
      const who=requireActor(await getAuthenticatedActor({}));
      return transaction(pool,async client=>{
        const result=await client.query(
          `INSERT INTO public.qri_control_actions(risk_item_id,action_type,description,responsible_user_id,responsible_name,due_date,status)
           SELECT r.id,$3,$4,$5,$6,$7,$8 FROM public.qri_risk_items r JOIN public.qri_analyses a ON a.id=r.analysis_id
           WHERE r.id=$1 AND a.id=$2 AND a.company_id=$9 AND a.status='draft' RETURNING *`,
          [riskId,analysisId,input.type||"prevention",clean(input.description),input.responsibleUserId||null,clean(input.responsibleName),input.dueDate||null,input.status||"planned",who.companyId]
        );
        if(!result.rows[0]) throw new Error("QRI_RISK_NOT_FOUND_OR_NOT_EDITABLE");
        await audit(client,analysisId,who.userId,"CONTROL_ACTION_CREATED","action",result.rows[0].id,result.rows[0]);
        return result.rows[0];
      });
    },
  // updateAction: explique le rôle de cette fonction et les données qu'elle traite.
    async updateAction({analysisId,riskId,actionId,input}) {
      if(["completed","verified"].includes(input.status)&&!clean(input.completionEvidence))throw new Error("QRI_ACTION_COMPLETION_EVIDENCE_REQUIRED");
      if(input.status==="verified"&&!clean(input.effectivenessResult))throw new Error("QRI_ACTION_EFFECTIVENESS_RESULT_REQUIRED");
      const who=requireActor(await getAuthenticatedActor({}));
      return transaction(pool,async client=>{
        const result=await client.query(
          `UPDATE public.qri_control_actions ca SET status=$4,completion_evidence=$5,effectiveness_result=$6,
           completed_at=CASE WHEN $4 IN ('completed','verified') THEN COALESCE(ca.completed_at,NOW()) ELSE ca.completed_at END,
           verified_at=CASE WHEN $4='verified' THEN NOW() ELSE ca.verified_at END,updated_at=NOW()
           FROM public.qri_risk_items r JOIN public.qri_analyses a ON a.id=r.analysis_id
           WHERE ca.id=$1 AND ca.risk_item_id=r.id AND r.id=$2 AND a.id=$3 AND a.company_id=$7 AND a.status='draft'
           RETURNING ca.*`,
          [actionId,riskId,analysisId,input.status,clean(input.completionEvidence),clean(input.effectivenessResult),who.companyId]
        );
        if(!result.rows[0]) throw new Error("QRI_ACTION_NOT_FOUND_OR_NOT_EDITABLE");
        await audit(client,analysisId,who.userId,"CONTROL_ACTION_UPDATED","action",actionId,result.rows[0]);
        return result.rows[0];
      });
    },
  // assessResidual: explique le rôle de cette fonction et les données qu'elle traite.
    async assessResidual({analysisId,riskId,input}) {
  // field: explique le rôle de cette fonction et les données qu'elle traite.
      for(const field of ["severity","occurrence","detectability"]){const value=Number(input[field]);if(!Number.isInteger(value)||value<1||value>5)throw new RangeError("QRI_RESIDUAL_"+field.toUpperCase()+"_MUST_BE_1_TO_5");}
  // field: explique le rôle de cette fonction et les données qu'elle traite.
      for(const field of ["severityRationale","occurrenceRationale","detectabilityRationale"]){if(!clean(input[field]))throw new Error("QRI_RESIDUAL_SCORE_RATIONALE_REQUIRED");}
      const who=requireActor(await getAuthenticatedActor({}));
      return transaction(pool,async client=>{
        const ready=await client.query(
          `SELECT r.id FROM public.qri_risk_items r JOIN public.qri_analyses a ON a.id=r.analysis_id
           WHERE r.id=$1 AND a.id=$2 AND a.company_id=$3 AND a.status='draft' AND a.method='amdec_developpee'
           AND EXISTS(SELECT 1 FROM public.qri_control_actions ca WHERE ca.risk_item_id=r.id AND ca.status IN ('completed','verified')) FOR UPDATE OF r`,
          [riskId,analysisId,who.companyId]
        );
        if(!ready.rows[0]) throw new Error("QRI_RESIDUAL_REQUIRES_IMPLEMENTED_CONTROL");
        const result=await client.query(
          `UPDATE public.qri_risk_items SET residual_severity=$3,residual_occurrence=$4,residual_detectability=$5,
           residual_severity_rationale=$6,residual_occurrence_rationale=$7,residual_detectability_rationale=$8,
           residual_acceptability=$9,updated_at=NOW() WHERE id=$1 AND analysis_id=$2 RETURNING *`,
          [riskId,analysisId,input.severity,input.occurrence,input.detectability,clean(input.severityRationale),clean(input.occurrenceRationale),clean(input.detectabilityRationale),clean(input.acceptability)]
        );
        await audit(client,analysisId,who.userId,"RESIDUAL_RISK_ASSESSED","risk",riskId,result.rows[0]);
        return result.rows[0];
      });
    }
  });
}
