var firstParameter, secondParameter, result;
var secondMassive = []; // Втория множител представен като масив
var letterToDigit = {}; // Списък с записани Букви към Цифри 
var usedLetters = ''; // Текст с използваните букви  
var letterMatrix = []; // Празен масив за бъдещата таблица с букви
var digitsMatrix = []; // Празен масив за бъдещата таблица с цифри
var solutionButtonFase = true; // Текущо състояние на бутона за резултат
var solutionMatrix = []; // Празен масив за бъдещата таблица за въвеждане на евентуални отговори
var tableLetterWithDigitsMatrix = [] // Празен масив за състоянието на клетките маркирани ли са или не
var multiplicationWon = false; // защита от двойно стартиране на класирането
var gameStartMs = null;      // старт на игровия час (за точките, Фаза 10)
var solutionUsed = false;    // ако е гледано решението — резултатът не се записва

// --- Стартови параметри чрез in-page модал (замества native prompt диалозите) ---
var pendingParamsCallback = null;

function openParametersModal(onConfirm, defaults) {
  pendingParamsCallback = onConfirm;
  setRadioValue('length-first', defaults.first);
  setRadioValue('length-second', defaults.second);
  document.getElementById('params-modal').showModal();
}

function setRadioValue(name, value) {
  var radio = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
  if (radio) radio.checked = true;
}

// Текущи дължини на множителите — като defaults при „Нова задача“
function currentParameterLengths() {
  return {
    first: isNaN(firstParameter) ? 3 : firstParameter.toString().length,
    second: isNaN(secondParameter) ? 3 : secondParameter.toString().length
  };
}

// Прилагане на избраните дължини и изчисляване на умножението
function applyParameters(firstLength, secondLength) {
  firstParameter = NaN;
  secondParameter = NaN;
  setParameters(firstLength);
  setParameters(secondLength);
  result = firstParameter * secondParameter;
  secondMassive = secondParameter.toString().split('').reverse().map(Number);
}

// Пълно стартиране на нова игра с дадени параметри
function startNewGame(firstLength, secondLength) {
  usedLetters = '';
  letterToDigit = {};
  secondMassive = [];
  letterMatrix = [];
  digitsMatrix = [];
  solutionMatrix = [];
  tableLetterWithDigitsMatrix = [];
  solutionButtonFase = true;
  solutionUsed = false; // нова задача — отново има право за класиране
  multiplicationWon = false;
  gameStartMs = Date.now();
  var winOverlay = document.getElementById('win-overlay');
  if (winOverlay) winOverlay.hidden = true;

  applyParameters(firstLength, secondLength);
  deleteAllTables();
  generateExpression();
  setTableLetterWithDigits();
  runTimer();
}

// Мащаб на таблиците: два независими слайдера — първият само за „Умножение“,
// вторият само за „Букви ↔ цифри“. Listener-ите се качват веднъж при стартиране,
// за да не се натрупват при всяко „Нова задача“
function initScaleSlider() {
  var taskSlider = document.getElementById('scale-slider');
  var lettersSlider = document.getElementById('scale-slider-letters');
  var taskTable = document.getElementById('table-task');
  var lettersTable = document.getElementById('table3-task');

  taskSlider.addEventListener('input', function () {
    taskTable.style.transform = 'scale(' + taskSlider.value + ')';
  });

  lettersSlider.addEventListener('input', function () {
    lettersTable.style.transform = 'scale(' + lettersSlider.value + ')';
  });
}

function setParameters(number){
    
  var parameter;

    switch (number) {
        case 1:
          parameter = Math.floor(Math.random() * 9) + 1;
          break;
        case 2:
          parameter = Math.floor(Math.random() * 90) + 10;
          break;
        case 3:
          parameter = Math.floor(Math.random() * 900) + 100;
          break;
        case 4:
          parameter = Math.floor(Math.random() * 9000) + 1000;
          break;
        case 5:
          parameter = Math.floor(Math.random() * 90000) + 10000;
          break;
        case 6:
          parameter = Math.floor(Math.random() * 900000) + 100000;
          break;
        case 7:
          parameter = Math.floor(Math.random() * 9000000) + 1000000;
          break;
        case 8:
          parameter = Math.floor(Math.random() * 90000000) + 10000000;
          break;
        case 9:
          parameter = Math.floor(Math.random() * 900000000) + 100000000;
          break;
        default:
          parameter = Math.floor(Math.random() * 999999999) + 1;
          break;
    }

    // Задаване конкретните стойности на двата основни параметъра, след като вече са били преобразувани в реялни числа
    isNaN(firstParameter) ? firstParameter = parameter : secondParameter = parameter;
}

function generateExpression() {

    // Създаване на списък с латинските букви, разбъркване и вземане на първите 10
    var letters = Array.from({length: 26}, (_, i) => String.fromCharCode('A'.charCodeAt(0) + i))
      .sort(() => Math.random() - 0.5)
      .slice(0, 10);

    // Добавяне на буквите към сложен обек с отношението им букви към цифри
    letters.forEach((letter, index) => {
      letterToDigit[index] = letter;
    });

    // Добавяне на цифрите към масива за цифри
    digitsMatrix.push((firstParameter + ' * ' + secondParameter ).split(''))
  
    // Обръщане на цифрите към букви
    var firstExpression = convertDigitsToLetter(firstParameter, letterToDigit);
    var secondExpression = convertDigitsToLetter(secondParameter, letterToDigit);

    // Добавяне на буквените стоиности към използваните букви
    usedLetters += firstExpression;
    usedLetters += secondExpression;
    
    var expression = firstExpression + ' * ' + secondExpression; 

    // Добавяне към таблицата на суб масив с буквите за умножението на двата множителя
    letterMatrix.push(expression.split('')); 

    // Дължина на израза за умножението на множителите
    var rowLength = expression.length;
  
    // Попълване на таблицата с буквите за отпечатване с резултатите от умножаването
    for (var i = 0; i < secondMassive.length; i++) {
      var sum = firstParameter * secondMassive[i];
      var sumToString = convertDigitsToLetter(sum, letterToDigit)
      var sumText = ' '.repeat(rowLength - sum.toString().length - i) + sumToString;
      usedLetters += sumToString;
      var subArray = sumText.split('');
      letterMatrix.push(subArray);

      var test = ' '.repeat(rowLength - sum.toString().length - i) + sum;
      digitsMatrix.push(test.split(''));
    }
  
    // Преобразуване на резултата от умножението в букви
    var sumResult = convertDigitsToLetter(result, letterToDigit);
    // Добавяне на резултата кам списъка с изпоплзваните букви
    usedLetters += sumResult;
    // Изчисляване на дължината на краиния резултат и преобразужането му в маасив от букви
    var textResultToPrint = (' '.repeat(rowLength - result.toString().length) + sumResult).split('');

    digitsMatrix.push((' '.repeat(rowLength - result.toString().length) + result).split(''));

    // Добавяне към таблицата на суб арай с буквите за резултата от умножението на двата множителя
    letterMatrix.push(textResultToPrint)

    // Добавяне на знака '+' в масива от данни, за по добра визуализация на действията
    letterMatrix[Math.ceil(secondMassive.length / 2)][0] = '+';

    createSolutionMatrix();
    printMatrix(letterMatrix);
}

function createSolutionMatrix() {
  var rows = letterMatrix.length;
  var columns = letterMatrix[0].length;

  solutionMatrix = Array.from({ length: rows }, () => new Array(columns));
}

function printMatrix( matrix, game = 'new' ) {
  const table = document.getElementById('table-task');

  // Изграждане на таблица спрямо данните от подадената матрицата
  matrix.forEach((x, index) => {
    const row = document.createElement('tr');
    // Добавяне на подчертавания под парвия и преди последния ред в таблицата
    if (index == 0 || index == secondMassive.length) row.classList.add("border-between-rows");

    x.forEach((letter, indexCol) => {
      const cell = document.createElement('td');
      cell.setAttribute('data-row', index);
      cell.setAttribute('data-coll', indexCol);

      if (/[a-zA-Z]/.test(letter)) {
        // Буквата и полето за отговор споделят една и съща колона
        const glyph = document.createElement('span');
        glyph.className = 'glyph';
        glyph.textContent = letter;
        cell.appendChild(glyph);
        createInputField(cell, game);
      } else {
        cell.textContent = letter;
      }

      row.appendChild(cell);
    });
    table.appendChild(row);
  });

  alignColumnGrid(matrix);
}

// Фиксирана колонова мрежа: и двете таблици споделят едни и съши колони,
// за да стои всеки отговор точно под съответната цифра/буква от умножението
function alignColumnGrid(matrix) {
  // Еднати колони в px: и двете таблици споделят една и съща мрежа от колони
  var cellPx = 34;
  var cols = matrix[0].length;
  ['table-task'].forEach(function (id) {
    var table = document.getElementById(id);
    table.style.tableLayout = 'fixed';
    table.style.width = 'auto';
    var old = table.querySelector('colgroup');
    if (old) old.remove();
    var colgroup = document.createElement('colgroup');
    for (var i = 0; i < cols; i++) {
      var col = document.createElement('col');
      col.style.width = cellPx + 'px';
      colgroup.appendChild(col);
    }
    table.insertBefore(colgroup, table.firstChild);
  });
}

function convertDigitsToLetter(number, letterToDigit) {
    var toPrint = '';
    number.toString().split('').forEach(function (n) {
      toPrint += letterToDigit[parseInt(n)];
    });
    return toPrint;
}

function setTableLetterWithDigits( game = 'new'){



  function toggleMark(event) {
    var cell = event.target;
    let row = cell.dataset.row;
    let coll = cell.dataset.coll;

    if (cell.tagName === 'SPAN' && cell.classList.contains('digit')) {
      cell.classList.toggle('marked');
      let isTrue = tableLetterWithDigitsMatrix[row][coll];
      tableLetterWithDigitsMatrix[row][coll] = isTrue ? false : true;

      checkLastPosibleDigit(row);
    }
  }

  var lettersContainer = document.getElementById('letters-container');

  var uniqueUsedLettersArray = filterUniqueLetters(); // Обединяване на уникалните символи в низ

  // Създавам нов празен масив ( попалнен със стоиноста false) за маркирване да се запаметява при saveGame
  if(game === 'new') tableLetterWithDigitsMatrix = Array.from({ length: uniqueUsedLettersArray.length }, 
      () => Array.from({ length: 10 }, () => false));

  for (var i = 0; i < uniqueUsedLettersArray.length; i++) {
      var row = document.createElement('tr');

      for (var j = 1; j <= 11; j++) {
        var digitCell = document.createElement('td');
        var digitSpan = document.createElement('span');
        digitSpan.setAttribute('data-row', i);
        digitSpan.setAttribute('data-coll', j - 2);
 
        switch(j){
          case 1:
             digitSpan.textContent = '-';
             digitCell.appendChild(digitSpan);
             row.appendChild(digitCell);
            break;
          case 11:
             digitSpan.textContent = 0;
             digitSpan.classList.add('digit');
             digitSpan.setAttribute('data-digit', 0);
             digitCell.appendChild(digitSpan);
             row.appendChild(digitCell);
            break;
          default:
             digitSpan.textContent = j - 1;
             digitSpan.classList.add('digit');
             digitSpan.setAttribute('data-digit', j - 1);
             digitCell.appendChild(digitSpan);
             row.appendChild(digitCell);             
            break;
        }  
        
        // Ако играте е от тип Заредена, то да попални ако има маркирани полета из таблицата
        if(game === 'load' && tableLetterWithDigitsMatrix[i][j-2]) digitSpan.classList.toggle('marked'); 
      }    

      row.addEventListener('mousedown', toggleMark);
      lettersContainer.appendChild(row);
    }

  //  Добавям буква в началото на всеки ред
  var rows = lettersContainer.getElementsByTagName('tr');

  for (var i = 0; i < uniqueUsedLettersArray.length; i++) {
    var letter = uniqueUsedLettersArray[i];
    var cell = document.createElement('td');
    cell.textContent = '?/' + letter;
    rows[i].insertBefore(cell, rows[i].firstChild);
  }

  if(game === 'load'){
    for (let index = 0; index < uniqueUsedLettersArray.length; index++) {
      checkLastPosibleDigit(index);    
    }
  }
}

function filterUniqueLetters() {
  return usedLetters
    .split('')
    .filter(function (item, index, arr) {
      return arr.indexOf(item) === index; // Филтриране на уникалните символи
    })
    .join("");
}

function showList(){
  // Получаване на референция към текстовото поле (конзолата)
  const textArea = document.getElementById('Textarea'); 

  // Прочитане на информацията от обекта и отпечатване на един ред
  let output = '';
  for (const key in letterToDigit) {

    var letter = letterToDigit[key];

    if(usedLetters.includes(letter)){
      output += ` ${letter} - ${key} /`;
    }
  }

  // Записване на резултата в текстовото поле
  textArea.value += '\n' + output;
}



function createInputField(cell, game) {
  var input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 1;

  // Попълване на вече въведени цифри (заредена игра или завръщане от „Решение“)
  var savedRow = solutionMatrix[cell.dataset.row];
  var saved = savedRow && savedRow[cell.dataset.coll];
  if (saved !== undefined && saved !== null && !isNaN(saved)) input.value = saved;

  input.addEventListener('input', () => {
    var inputValue = Number(input.value);
    var isValidNumber = !isNaN(inputValue) && inputValue >= 0 && inputValue <= 9;

    if (!isValidNumber) {
      input.value = '';
    } else {
      var value = input.value.slice(0, 1);
      input.value = value;
      solutionMatrix[cell.dataset.row][cell.dataset.coll] = value;
      checkMultiplicationWin();
    }
  });

  cell.appendChild(input);
}


// Проверка за пълно решение: всяка буквена клетка е попълнена и съвпада
// с верната цифра от digitsMatrix. Виква се само при победа → класиране.
function checkMultiplicationWin() {
  if (multiplicationWon || !letterMatrix.length) return;
  for (var r = 0; r < letterMatrix.length; r++) {
    for (var c = 0; c < letterMatrix[r].length; c++) {
      if (!/[a-zA-Z]/.test(letterMatrix[r][c])) continue;
      var given = solutionMatrix[r] ? solutionMatrix[r][c] : undefined;
      var correct = digitsMatrix[r] ? digitsMatrix[r][c] : undefined;
      if (given === undefined || given === null || given === '') return;
      if (String(given) !== String(correct)) return;
    }
  }
  onMultiplicationWin();
}

function onMultiplicationWin() {
  multiplicationWon = true;
  if (timerFrameId !== null) {
    cancelAnimationFrame(timerFrameId);
    timerFrameId = null;
  }
  var elapsedSeconds = gameStartMs
    ? Math.max(0, Math.floor((Date.now() - gameStartMs) / 1000))
    : 0;
  var totalDigits = firstParameter.toString().length + secondParameter.toString().length;
  var winOverlay = document.getElementById('win-overlay');
  var winSummary = document.getElementById('win-summary');
  if (winSummary) {
    winSummary.textContent = 'Умножение с ' + totalDigits + ' цифри общо · Време: ' +
      Math.floor(elapsedSeconds / 60) + ':' + String(elapsedSeconds % 60).padStart(2, '0');
  }
  if (winOverlay) winOverlay.hidden = false;
  // Класиране: точки само при спечелена игра (Фаза 10).
  if (window.LGLeaderboard) {
    window.LGLeaderboard.winFlow({
      game: 'multiplication',
      level: String(totalDigits),
      stats: { seconds: elapsedSeconds },
      disqualified: solutionUsed
    });
  }
}


function executeCommand() {
  const textarea = document.getElementById('Textarea');
  const command = getSelectedText(textarea);

  switch(command){
    case "showList":
      showList();
      break;
    case "clear":
      clearTextarea();
      break;
    default:
      console.log('Невалидна команда');
      break;
  }
}

function getSelectedText(element) {
  const start = element.selectionStart;
  const end = element.selectionEnd;
  return element.value.substring(start, end).trim();
}

function deleteAllTables() {
  var table = document.getElementById('table-task'); // Идентификация на елемента, която искаме да изтрием
  deleteElements(table);


  var tbody = document.getElementById('letters-container');
  deleteElements(tbody);
}


function deleteElements(element) {
  while (element.firstChild) {
    element.firstChild.remove();  // Изтриване на първия дете елемент (ред) докато има такива
  }
}

function clearTextarea() {
  var textarea = document.getElementById('Textarea');
  textarea.value = '';
}

function logToConsole(message) {
  var textarea = document.getElementById('Textarea');
  textarea.value += '\n' + message;
}

// „Нова задача“: модалът пита за дължините, потвърждението стартира играта
function reloadGame(){
  openParametersModal(startNewGame, currentParameterLengths());
}

function showSolution(){
  // Първо натискане на бутона за решение → предупреждение + трайна забрана за запис.
  if (!solutionUsed) {
    solutionUsed = true;
    if (window.LGLeaderboard) {
      window.LGLeaderboard.toast(
        'Внимание: използва решението — резултатът ти няма да бъде записан в класациите.',
        'warn');
    }
    // Ако има запазена игра, актуализирай забраната в нея, за да важи и след зареждане.
    try {
      var existing = localStorage.getItem('multiplication-save');
      if (existing) {
        var saveData = JSON.parse(existing);
        saveData.solutionUsed = true;
        localStorage.setItem('multiplication-save', JSON.stringify(saveData));
      }
    } catch (e) { /* повреден запис — играта продължава нормално */ }
  }
  var table = document.getElementById('table-task'); // Идентификация на елемента, която искаме да изтрием
  deleteElements(table);

  if(solutionButtonFase){
    printMatrix(digitsMatrix);
    solutionButtonFase = false;
  }else{
    printMatrix(letterMatrix);
    solutionButtonFase = true;
  }
}

function clearTable(){
  var tbody = document.getElementById('letters-container');
  deleteElements(tbody);

  setTableLetterWithDigits();
}

var timerFrameId = null;

function runTimer(){
  // Един активен rAF цикъл: старият се спира, за да не се натрупват таймери при рестарт
  if (timerFrameId !== null) cancelAnimationFrame(timerFrameId);
   // Функция за форматиране на числото с водеща нула
   function formatNumber(number) {
    return number < 10 ? "0" + number : number;
  }

  // Функция за обновяване на таймера
  function updateTimer() {
    var currentTime = new Date();
    var elapsedTime = currentTime - startTime;

    // Пресмятане на изминалото време в часове, минути и секунди
    var hours = Math.floor(elapsedTime / 3600000);
    var minutes = Math.floor((elapsedTime % 3600000) / 60000);
    var seconds = Math.floor((elapsedTime % 60000) / 1000);

    // Форматиране на числата с водеща нула
    var formattedHours = formatNumber(hours);
    var formattedMinutes = formatNumber(minutes);
    var formattedSeconds = formatNumber(seconds);

    // Показване на времето във формата "час : минути : секунди"
    document.getElementById("timer").textContent = formattedHours + " : " + formattedMinutes + " : " + formattedSeconds;

    // Повтаряне на функцията за обновяване на таймера на следващият тик
    timerFrameId = requestAnimationFrame(updateTimer);
  }

  // Запазване на стартовата дата и стартиране на таймера
  var startTime = new Date();
  updateTimer();
}

function checkLastPosibleDigit(row){
  let falseCount = 0;
  let falseIndex = -1;

  for (let index = 0; index < tableLetterWithDigitsMatrix[row].length; index++) {
    if(tableLetterWithDigitsMatrix[row][index] === false){
      falseCount++;
      falseIndex = index;
    }

    if (falseCount > 1 ) break;
  }

  let lettersContainer = document.getElementById('letters-container');
  let cell = lettersContainer.rows[row].cells[0];
  let cellOldTContent = cell.textContent;

  if (falseCount === 1) {    
    cell.textContent = (falseIndex + 1 === 10 ? 0 : falseIndex + 1) + '/' + cellOldTContent[cellOldTContent.length - 1];
  } else {
    cell.textContent = '?/' + cellOldTContent[cellOldTContent.length - 1]; 
  }
}

function saveGame(){
  var toSave = {
    firstParameter : firstParameter,
    secondParameter : secondParameter,
    result : result,
    secondMassive : secondMassive,
    letterToDigit : letterToDigit,
    usedLetters : usedLetters,
    letterMatrix : letterMatrix,
    digitsMatrix : digitsMatrix,
    solutionButtonFase : solutionButtonFase,
    solutionMatrix : solutionMatrix,
    tableLetterWithDigitsMatrix : tableLetterWithDigitsMatrix,
    solutionUsed : solutionUsed
  };

  // Преобразуване на масива в JSON
  var json = JSON.stringify(toSave);

  // Записване на JSON в localStorage
  // Ключът е уникален за играта, за да не се конкури със запаметяванията на други игри от платформата
  localStorage.setItem('multiplication-save', json);

  // Получаване на референция към текстовото поле (конзолата)
  const textArea = document.getElementById('Textarea'); 

  // Записване на резултата в текстовото поле
  textArea.value += '\n' + 'Играта е запаметена!';
}

function loadGame(){
  // Получаване на референция към текстовото поле (конзолата)
  const textArea = document.getElementById('Textarea'); 

  if (localStorage.getItem('multiplication-save') !== null) {
    // Взимане на JSON от localStorage
    var storedJson = localStorage.getItem('multiplication-save');

    // Преобразуване на JSON в масиви
    var gameData = JSON.parse(storedJson);

    // Презаписване на данните от фаила към текущата игра 
    firstParameter = gameData.firstParameter,
    secondParameter = gameData.secondParameter;
    result = gameData.result;
    secondMassive = gameData.secondMassive;
    letterToDigit = gameData.letterToDigit;
    usedLetters = gameData.usedLetters;
    letterMatrix = gameData.letterMatrix;
    digitsMatrix = gameData.digitsMatrix;
    solutionButtonFase = gameData.solutionButtonFase;
    solutionMatrix = gameData.solutionMatrix;
    tableLetterWithDigitsMatrix = gameData.tableLetterWithDigitsMatrix;
    solutionUsed = !!gameData.solutionUsed; // старите записи нямат полето → false

    // Премахване на старата визуализация
    deleteAllTables()

    // Стартиране на играта използвайки данните
    printMatrix(letterMatrix, 'load');
    setTableLetterWithDigits('load');

    // Използване на масивите
    textArea.value += '\n' + 'Играта е заредена!';
  } else {
    // Записване на резултата в текстовото поле
    textArea.value += '\n' + 'Няма запаметена игра!';
  }
}


// --- Свързване на бутоните (без inline onclick в markup-а) ---
document.getElementById('btn-new').addEventListener('click', reloadGame);
document.getElementById('btn-solution').addEventListener('click', showSolution);
document.getElementById('btn-save').addEventListener('click', saveGame);
document.getElementById('btn-load').addEventListener('click', loadGame);
document.getElementById('btn-list').addEventListener('click', showList);
document.getElementById('btn-clear').addEventListener('click', clearTable);
document.getElementById('btn-run').addEventListener('click', executeCommand);
document.getElementById('btn-win-new').addEventListener('click', reloadGame);

// Табло с най-добри резултати (🏆 Топ 5). Нивото е броят цифри на множителите.
if (window.LGLeaderboard) {
  var multLevels = [];
  for (var d = 2; d <= 12; d++) {
    multLevels.push({ value: String(d), label: d + ' цифри' });
  }
  window.LGLeaderboard.attachTop5Button(document.getElementById('btn-top5'), {
    game: 'multiplication',
    getLevel: function () {
      if (isNaN(firstParameter) || isNaN(secondParameter)) return '6';
      return String(firstParameter.toString().length + secondParameter.toString().length);
    },
    levels: multLevels
  });
}

// --- Модал за стартови параметри: потвърждение, отказ и Esc ---
document.getElementById('params-form').addEventListener('submit', function () {
  var first = Number(document.querySelector('input[name="length-first"]:checked').value);
  var second = Number(document.querySelector('input[name="length-second"]:checked').value);
  var callback = pendingParamsCallback;
  pendingParamsCallback = null;
  if (callback) callback(first, second);
});

document.getElementById('params-cancel').addEventListener('click', function () {
  document.getElementById('params-modal').close();
});

document.getElementById('params-modal').addEventListener('cancel', function () {
  pendingParamsCallback = null;
  if (!document.getElementById('table-task').rows.length) {
    logToConsole('Играта не е стартирана: параметрите не са потвърдени.');
  }
});

function initializeGame() {
  initScaleSlider();
  openParametersModal(startNewGame, { first: 3, second: 3 });
}

initializeGame();