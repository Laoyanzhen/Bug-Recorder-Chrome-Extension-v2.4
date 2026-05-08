// popup.js - 支持区分页签、链接、按钮的步骤格式化
// 版本 v2.4 - 配合防抖输入记录

function optimizeSteps(steps) {
  if (!steps || !Array.isArray(steps)) return [];
  const result = [];
  
  for (let i = 0; i < steps.length; i++) {
    const curr = steps[i];
    const next = steps[i + 1];
    
    if (curr.type === 'input' && next && next.action === 'login') {
      result.push({ desc: '输入账号信息并执行登录', type: 'combined' });
      i++;
      continue;
    }
    
    result.push(curr);
  }
  
  return result;
}

function formatSteps(steps) {
  if (!steps || steps.length === 0) return '暂无操作步骤';
  
  const optimized = optimizeSteps(steps);
  
  return optimized.map((s, i) => {
    if (s.type === 'input') {
      const label = s.label || '输入框';
      const value = s.value || '';
      const displayValue = value.length > 50 ? value.substring(0, 47) + '...' : value;
      return `${i + 1}. 在「${label}」输入「${displayValue}」`;
    }
    
    if (s.type === 'click') {
      const elementType = s.elementType || 'button';
      const label = s.label || '元素';
      
      switch (elementType) {
        case 'tab':
          return `${i + 1}. 切换到「${label}」页签`;
        case 'link':
          return `${i + 1}. 点击链接「${label}」`;
        case 'button':
          return `${i + 1}. 点击「${label}」按钮`;
        default:
          return `${i + 1}. 点击「${label}」`;
      }
    }
    
    if (s.type === 'combined') {
      return `${i + 1}. ${s.desc}`;
    }
    
    if (s.type === 'navigate') {
      return `${i + 1}. 导航至: ${s.url || '未知页面'}`;
    }
    
    return `${i + 1}. ${JSON.stringify(s)}`;
  }).join('\n');
}

function getTab(cb) {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    if (tabs && tabs[0]) {
      cb(tabs[0]);
    } else {
      console.warn('无法获取当前活动标签页');
      cb(null);
    }
  });
}

function updateStats(steps) {
  const statsDiv = document.getElementById('stats');
  if (!steps || steps.length === 0) {
    statsDiv.style.display = 'none';
    return;
  }
  
  statsDiv.style.display = 'flex';
  const clickCount = steps.filter(s => s.type === 'click').length;
  const inputCount = steps.filter(s => s.type === 'input').length;
  
  document.getElementById('clickCount').textContent = clickCount;
  document.getElementById('inputCount').textContent = inputCount;
  document.getElementById('totalSteps').textContent = steps.length;
}

function refreshOutputAndStats() {
  getTab(tab => {
    if (!tab) return;
    chrome.tabs.sendMessage(tab.id, { action: 'GET_STEPS' }, (response) => {
      if (chrome.runtime.lastError) {
        console.debug('无法获取步骤数据:', chrome.runtime.lastError.message);
        return;
      }
      const steps = response || [];
      updateStats(steps);
    });
  });
}

async function updateUI() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['recording'], (res) => {
      const isRecording = res.recording === true;
      const startBtn = document.getElementById('start');
      const stopBtn = document.getElementById('stop');
      const statusTextEl = document.getElementById('statusText');
      const statusBadge = document.getElementById('statusBadge');
      
      if (isRecording) {
        startBtn.disabled = true;
        stopBtn.disabled = false;
        if (statusTextEl) statusTextEl.innerText = '录制中...';
        statusBadge.className = 'status-badge recording';
        statusBadge.innerHTML = '<span class="recording-dot"></span><span>🔴 录制中</span>';
      } else {
        startBtn.disabled = false;
        stopBtn.disabled = true;
        if (statusTextEl) statusTextEl.innerText = '未录制';
        statusBadge.className = 'status-badge idle';
        statusBadge.innerHTML = '<span>⚪</span><span>未录制</span>';
      }
      resolve(isRecording);
    });
  });
}

function notifyRecordingStateToTab(isRecording) {
  getTab(tab => {
    if (!tab) return;
    chrome.tabs.sendMessage(tab.id, { 
      action: 'SET_RECORDING_STATE', 
      recording: isRecording 
    }).catch(() => {
      console.debug('通知录制状态失败');
    });
  });
}

document.getElementById('start').onclick = () => {
  chrome.storage.local.set({ recording: true }, () => {
    updateUI().then(() => {
      notifyRecordingStateToTab(true);
      refreshOutputAndStats();
    });
  });
};

document.getElementById('stop').onclick = () => {
  chrome.storage.local.set({ recording: false }, () => {
    updateUI().then(() => {
      notifyRecordingStateToTab(false);
      refreshOutputAndStats();
    });
  });
};

document.getElementById('export').onclick = () => {
  getTab(tab => {
    if (!tab) {
      document.getElementById('output').value = '错误: 无法连接到当前页面，请刷新页面后重试。';
      document.getElementById('charCount').textContent = document.getElementById('output').value.length + ' 字符';
      return;
    }
    chrome.tabs.sendMessage(tab.id, { action: 'GET_STEPS' }, (steps) => {
      if (chrome.runtime.lastError) {
        const errMsg = '无法获取步骤: 请确保当前页面已加载Bug Recorder扩展 (刷新页面后重试)';
        document.getElementById('output').value = errMsg;
        document.getElementById('charCount').textContent = errMsg.length + ' 字符';
        updateStats([]);
        return;
      }
      const stepsArray = steps || [];
      const formatted = formatSteps(stepsArray);
      const outputTextarea = document.getElementById('output');
      outputTextarea.value = formatted;
      
      document.getElementById('charCount').textContent = formatted.length + ' 字符';
      updateStats(stepsArray);
      
      navigator.clipboard.writeText(formatted).then(() => {
        const exportBtn = document.getElementById('export');
        const originalText = exportBtn.innerHTML;
        exportBtn.innerHTML = '✅ 已复制！';
        setTimeout(() => {
          exportBtn.innerHTML = originalText;
        }, 1500);
      }).catch(() => {
        const exportBtn = document.getElementById('export');
        const originalText = exportBtn.innerHTML;
        exportBtn.innerHTML = '⚠️ 手动复制';
        setTimeout(() => {
          exportBtn.innerHTML = originalText;
        }, 1200);
      });
    });
  });
};

document.getElementById('clear').onclick = () => {
  getTab(tab => {
    if (!tab) return;
    chrome.tabs.sendMessage(tab.id, { action: 'CLEAR_STEPS' }, () => {
      document.getElementById('output').value = '';
      document.getElementById('charCount').textContent = '0 字符';
      document.getElementById('stats').style.display = 'none';
      
      const clearBtn = document.getElementById('clear');
      const originalText = clearBtn.innerHTML;
      clearBtn.innerHTML = '✅ 已清空';
      setTimeout(() => {
        clearBtn.innerHTML = originalText;
      }, 1500);
      
      updateStats([]);
    });
  });
};

document.getElementById('output').addEventListener('input', function() {
  const len = this.value.length;
  document.getElementById('charCount').textContent = len + ' 字符';
});

let pollingInterval = null;

function startPolling() {
  if (pollingInterval) clearInterval(pollingInterval);
  pollingInterval = setInterval(() => {
    updateUI();
    chrome.storage.local.get(['recording'], (res) => {
      if (res.recording) {
        getTab(tab => {
          if (tab && tab.id) {
            chrome.tabs.sendMessage(tab.id, { action: 'GET_STEPS' }, (steps) => {
              if (!chrome.runtime.lastError && steps) {
                updateStats(steps);
              }
            });
          }
        });
      }
    });
  }, 800);
}

async function init() {
  await updateUI();
  refreshOutputAndStats();
  
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.recording) {
      updateUI();
      const newRecordingState = changes.recording.newValue;
      notifyRecordingStateToTab(newRecordingState);
      refreshOutputAndStats();
    }
  });
  
  getTab(tab => {
    if (tab && tab.id) {
      chrome.tabs.sendMessage(tab.id, { action: 'GET_RECORDING_STATE' }, (response) => {
        if (!chrome.runtime.lastError && response !== undefined && response.recording !== undefined) {
          chrome.storage.local.get(['recording'], (localRes) => {
            if (localRes.recording !== response.recording) {
              chrome.storage.local.set({ recording: response.recording }, () => {
                updateUI();
              });
            }
          });
        }
      });
    }
  });
  
  startPolling();
}

init();

window.addEventListener('unload', () => {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
  }
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    updateUI();
    refreshOutputAndStats();
  }
});