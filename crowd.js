// The crowd: what's written on the banners, the tifos, who sits where, and what makes them boo. Plain lists, made to be edited.
// {TEAM} becomes the team's name and {CODE} its three letters. How the fans look and move is in game.js.
window.TURF_CROWD = {
  // how much of the two long sides is the first team's (.5 is half and half; a real home ground would be about .8)
  homeShare: .6,
  // how many of a team's fans wear its colours; the rest come in their own clothes
  inColours: .9,

  // what they boo or whistle at. true or false; the numbers can be changed
  boos: {
    theirPenalty: true,      // the other team are about to take a penalty
    foulOnUs: true,          // one of theirs fouls one of ours
    cardForUs: true,         // one of ours is booked or sent off
    slowPassing: true,       // our own team keep passing it about in their own half...
    slowPassingAfter: 22,    // ...for this many seconds
    losingBadly: 3           // the whistle goes at half time or full time and we're losing by this many (0: never)
  },
  // some of them go home early: losing by this many, this far through the match (0 to 1)
  leaveEarly: { losingBy: 3, from: .75 },

  // Banners: [words, style]. Styles: 'plain' (shirt colour), 'swap' (second colour), 'bars' (a stripe above and below), 'halves', 'sheet' (a painted bed sheet)
  banners: [
    ['{TEAM}', 'bars'],
    ['COME ON {CODE}', 'plain'],
    ['HERE FOR EVERY MINUTE', 'sheet'],
    ['THE TWELFTH PLAYER', 'swap'],
    ['WE NEVER STOP SINGING', 'sheet'],
    ['{TEAM} TOGETHER', 'halves'],
    ['LOUD AND PROUD', 'bars'],
    ['ONE TEAM ONE DREAM', 'plain'],
    ['BELIEVE', 'swap'],
    ['MUM I\'M ON TELLY', 'sheet'],
    ['FOLLOWING {CODE} ANYWHERE', 'plain'],
    ['{CODE}', 'halves']
  ],
  // Tifos: the giant picture over the end at kick-off. design: 'rays', 'stripes', 'ball', 'heart', 'scarf'
  tifos: [
    { design: 'rays', words: '{TEAM}' },
    { design: 'ball', words: 'THIS IS OUR HOUSE' },
    { design: 'stripes', words: 'COME ON {TEAM}' },
    { design: 'heart', words: '{TEAM}' },
    { design: 'scarf', words: '{TEAM} TILL THE END' }
  ],

  // One team's own banners and tifo go here, by its three letters. Anything left out comes from the lists above. For example:
  //   ENG: { banners: [['OUR OWN WORDS', 'bars']], tifo: { design: 'rays', words: 'OUR OWN WORDS' } }
  // draw: a function (g, w, h, kit) that paints the whole tifo itself, for a picture of a legend later on
  teams: {
  }
};
