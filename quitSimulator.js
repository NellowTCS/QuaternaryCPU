// quitSimulator.js

class Quit {
    constructor(value) {
      if (![0,1,2,3].includes(value)) throw new Error("Quit must be 0–3");
      this.value = value;
    }
    get voltage() { return [0.0,0.25,0.5,1.0][this.value]; }
  
    // Digital ops
    static and(a,b){ return new Quit(Math.min(a.value,b.value)); }
    static or(a,b){ return new Quit(Math.max(a.value,b.value)); }
    static xor(a,b){ return new Quit((a.value+b.value)%4); }
    static nand(a,b){ return new Quit(3 - Math.min(a.value,b.value)); }
    static nor(a,b){ return new Quit(3 - Math.max(a.value,b.value)); }
    static not(a){ return new Quit(3 - a.value); }
  
    // ALU for CPU
    static alu(op, dest, src) {
      const a = dest.value, b = src.value;
      switch(op) {
        case "ADD": return new Quit((a+b)%4);
        case "SUB": return new Quit((a-b+4)%4);
        case "MUL": return new Quit((a*b)%4);
        case "DIV": return new Quit(b===0?0:Math.floor(a/b)%4);
        default: throw new Error("Bad ALU op");
      }
    }
  }
  
  class MiniCPU {
    constructor() {
      this.registers = [new Quit(0),new Quit(0),new Quit(0),new Quit(0)];
      this.memory = []; // will hold instruction objects
      this.pc = 0;
    }
  
    loadProgram(instrs) {
      this.memory = instrs;
      this.pc = 0;
    }
  
    step() {
      if (this.memory.length === 0) return;
      const inst = this.memory[this.pc];
      const R = this.registers;
      let doIncrement = true;
  
      switch(inst.opcode) {
        case 'LOAD':
          R[inst.reg] = new Quit(inst.value); break;
        case 'ADD': case 'SUB': case 'MUL': case 'DIV':
          R[inst.dest] = Quit.alu(inst.opcode, R[inst.dest], R[inst.src]);
          break;
        case 'JMP':
          this.pc = inst.address; doIncrement=false; break;
        case 'CJMP':
          if (R[inst.reg].value !== 0) { this.pc = inst.address; doIncrement=false; }
          break;
        case 'NOP': break;
        default:
          throw new Error(`Unknown opcode ${inst.opcode}`);
      }
  
      if (doIncrement) {
        this.pc = (this.pc + 1) % this.memory.length;
      }
    }
  
    getState() {
      return {
        pc: this.pc,
        regs: this.registers.map(r=>r.value)
      };
    }
  }
  
  document.addEventListener("DOMContentLoaded", () => {
    // Elements
    const noiseLevel   = document.getElementById("noiseLevel");
    const noiseValue   = document.getElementById("noiseValue");
    const valueA       = document.getElementById("valueA");
    const valueB       = document.getElementById("valueB");
    const operation    = document.getElementById("operation");
    const computeBtn   = document.getElementById("computeBtn");
    const resultDiv    = document.getElementById("result");
  
    const programArea      = document.getElementById("programArea");
    const loadProgramBtn   = document.getElementById("loadProgramBtn");
    const memoryDiv        = document.getElementById("memory");
  
    const stepCountInput   = document.getElementById("stepCount");
    const stepNCyclesBtn   = document.getElementById("stepNCyclesBtn");
    const programCounter   = document.getElementById("programCounter");
    const registersDiv     = document.getElementById("registers");
  
    // CPU instance
    const cpu = new MiniCPU();
  
    // Update noise label
    noiseLevel.addEventListener("input", () => {
      noiseValue.textContent = parseFloat(noiseLevel.value).toFixed(2);
    });
  
    // Logic computation with noise simulation
    computeBtn.addEventListener("click", () => {
      try {
        const a = new Quit(+valueA.value);
        const b = new Quit(+valueB.value);
        let outQ;
        switch(operation.value) {
          case "and":  outQ = Quit.and(a,b); break;
          case "or":   outQ = Quit.or(a,b); break;
          case "xor":  outQ = Quit.xor(a,b); break;
          case "nand": outQ = Quit.nand(a,b); break;
          case "nor":  outQ = Quit.nor(a,b); break;
          case "notA": outQ = Quit.not(a); break;
          case "notB": outQ = Quit.not(b); break;
          default: throw new Error("Unknown op");
        }
        const idealV = outQ.voltage;
        const noise  = (Math.random()*2 - 1) * parseFloat(noiseLevel.value);
        const measV  = Math.max(0, Math.min(1, idealV + noise));
        // thresholds: 0.125,0.375,0.75
        let readVal;
        if      (measV < 0.125) readVal = 0;
        else if (measV < 0.375) readVal = 1;
        else if (measV < 0.75)  readVal = 2;
        else                     readVal = 3;
        const ok = readVal === outQ.value;
  
        resultDiv.textContent =
          `Ideal: ${idealV.toFixed(2)} V → Measured: ${measV.toFixed(2)} V → ` +
          `Read: ${readVal} ${ok?'' : '(ERROR!)'}`;
      } catch (e) {
        resultDiv.textContent = "Error: " + e.message;
      }
    });
  
    // Program loading
    loadProgramBtn.addEventListener("click", () => {
      const lines = programArea.value
        .split("\n")
        .map(l => l.trim())
        .filter(l => l && !l.startsWith("//"));
      const instrs = lines.map((line, i) => {
        const parts = line.split(/\s+/);
        const op = parts[0].toUpperCase();
        switch(op) {
          case 'LOAD':
            return { opcode:'LOAD', reg: +parts[1].slice(1), value:+parts[2] };
          case 'ADD': case 'SUB': case 'MUL': case 'DIV':
            return {
              opcode: op,
              dest: +parts[1].slice(1),
              src:  +parts[2].slice(1)
            };
          case 'JMP':
            return { opcode:'JMP', address:+parts[1] };
          case 'CJMP':
            return { opcode:'CJMP', reg:+parts[1].slice(1), address:+parts[2] };
          case 'NOP':
            return { opcode:'NOP' };
          default:
            throw new Error(`Line ${i+1}: Unknown instruction ${op}`);
        }
      });
      cpu.loadProgram(instrs);
      memoryDiv.textContent =
        `Loaded ${instrs.length} instructions:\n` +
        instrs.map((ins,i)=>`${i}: ${ins.opcode} ${ins.reg!==undefined? 'R'+ins.reg+' ' : ''}${ins.dest!==undefined? 'R'+ins.dest+' R'+ins.src : ''}${ins.address!==undefined? ins.address: ''}${ins.value!==undefined? ins.value:''}`)
        .join("\n");
      // Show initial state
      const st = cpu.getState();
      programCounter.textContent = `PC: ${st.pc}`;
      registersDiv.textContent   = `Regs: [${st.regs.join(", ")}]`;
    });
  
    // Step N cycles
    stepNCyclesBtn.addEventListener("click", () => {
      let n = parseInt(stepCountInput.value,10);
      if (isNaN(n)||n<1) n=1;
      for (let i=0;i<n;i++) cpu.step();
      const st = cpu.getState();
      programCounter.textContent = `PC: ${st.pc}`;
      registersDiv.textContent   = `Regs: [${st.regs.join(", ")}]`;
    });
  });
  