import {NodeBuilder,FunctionNode,FloatType} from 'three/webgpu';
import {viewportDepthTexture} from 'three/tsl';

// The shader layout functions capture uniforms. Cache by declaration name in
// each builder/stage, also coalescing MaterialX's cloned native declarations.
// The upstream backend-wide cache loses captured bindings across pipelines.
NodeBuilder.prototype.buildFunctionNode=function(shaderNode){
  const stages=this._waterLayoutFunctions??={};
  const cache=stages[this.shaderStage||'default']??=new Map();
  const name=shaderNode.layout.name;
  let fn=cache.get(name);
  if(!fn){
    fn=new FunctionNode();cache.set(name,fn);
    const previous=this.currentFunctionNode;
    this.currentFunctionNode=fn;
    try{fn.code=this.buildFunctionCode(shaderNode);}finally{this.currentFunctionNode=previous;}
  }
  return fn;
};

// Three's physical transmission builds its normal graph in two sub-contexts.
// Those contexts register the same MaterialX function twice. Share identical
// declarations only; conflicting definitions must remain a visible error.
NodeBuilder.prototype.getCodes=function(stage){
  const declarations=new Map();let result='';
  for(const code of this.codes[stage]||[]) {
    if(declarations.has(code.name)) {
      if(declarations.get(code.name)!==code.code)throw Error('Conflicting shader declaration: '+code.name);
      continue;
    }
    declarations.set(code.name,code.code);result+=code.code+'\n';
  }
  return result;
};

// Particle-fluid ray marching reads the scene's depth. The ocean pass renders depth32float.
viewportDepthTexture().value.type=FloatType;
