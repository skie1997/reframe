const getTheme=()=>wx.getStorageSync('kapian-theme')==='dark'?'dark':'light'
function applyTheme(theme){wx.setNavigationBarColor({frontColor:theme==='dark'?'#ffffff':'#000000',backgroundColor:theme==='dark'?'#000000':'#f3f0e9',animation:{duration:200,timingFunc:'easeIn'}});wx.setBackgroundColor({backgroundColor:theme==='dark'?'#000000':'#f3f0e9'})}
module.exports={getTheme,applyTheme}
