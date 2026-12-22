// 灰度画的是堆盐厚度。底板、光照和盐晶由后台逐粒铺出。
export function saltMask(marks: number[]) {
  const canvas = typeof document === 'undefined' ? new OffscreenCanvas(1440, 960) : document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 960;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = 'black';
  g.fillRect(0, 0, 1440, 960);
  g.lineCap = g.lineJoin = 'round';
  function paint(d: string, amount = 240, width = 0) {
    const path = new Path2D(d);
    g.strokeStyle = g.fillStyle = 'rgb(' + [amount, amount, amount].join(',') + ')';
    if (width) {
      g.lineWidth = width;
      g.stroke(path);
    } else g.fill(path);
  }
  function circle(x: number, y: number, radius: number, amount = 238) {
    g.fillStyle = 'rgb(' + [amount, amount, amount].join(',') + ')';
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fill();
  }

  // 透过薄盐的灯光，月牙由两道弧线围成。
  const beam = g.createLinearGradient(1020, 0, 422, 0);
  beam.addColorStop(0, '#aaa');
  beam.addColorStop(1, '#000');
  g.fillStyle = beam;
  g.fill(new Path2D('M1013 282 L426 126 L426 295 L1013 295 Z'));
  paint('M1005 281 L500 148 M1000 295 L588 295', 54, 3);
  paint('M345 110 A99 99 0 1 0 418 273 A105 105 0 0 1 345 110');
  for (const [x, y, size] of [[507, 365, 42], [616, 326, 27], [415, 342, 21], [1225, 348, 26]]) {
    g.save();
    g.translate(x, y);
    g.scale(size / 40, size / 40);
    paint('M-53 -16 Q-13 -17 0 0 Q12 -25 55 -25 Q18 -12 1 20 Q-16 -5 -53 -16');
    g.restore();
  }
  // 航标塔和黑礁，窗格与横纹直接露出石板。
  paint('M931 546 L981 352 H1079 L1124 552 L1063 537 L1015 557 Z');
  paint('M1031 354 H1079 L1124 552 L1062 539 Z', 112);
  paint('M954 411 Q1030 434 1103 409 L1114 444 Q1022 472 944 446 Z', 0);
  paint('M965 411 L958 452 M1093 416 L1103 450', 238, 9);
  paint('M1005 555 V507 A16 16 0 0 1 1037 507 V554 Z M1007 369 H1028 V398 H1007 Z', 0);
  paint('M949 332 H1111 L1080 354 H979 Z M963 259 Q1027 186 1096 259 Z');
  paint('M1030 240 V199 M980 260 V330 M1081 260 V330 M959 331 V304 H1102 V331', 210, 8);
  paint('M944 327 H1118 M964 259 H1096', 235, 9);
  paint('M999 304 H1064 M979 305 V326 M1082 305 V326', 0, 7);
  circle(1030, 195, 8);
  circle(1029, 285, 19);
  paint('M741 638 L854 572 L908 566 L950 528 L1021 538 L1062 519 L1162 550 L1185 585 L1262 589 L1322 638 Z', 90);
  paint('M741 638 L854 572 L908 566 L950 528 L1021 538 L1062 519 L1162 550 L1185 585 L1262 589 L1322 638', 235, 10);
  paint('M858 631 L944 544 L907 608 L931 596 Z M986 610 L1060 531 L1042 572 Z M1100 615 L1146 553 L1182 586 L1140 576 Z', 192);
  paint('M847 621 L939 553 L914 597 Z M951 616 L1005 548 L992 583 Z M1067 605 L1103 545 L1114 594 Z', 0);

  // 翻卷的浪头保留手指刮出的深槽，浪尾沿真实耙纹分成粗细不同的几股。
  paint('M73 712 C246 690 221 424 451 421 C584 420 668 540 566 607 C590 499 415 537 483 614 C610 771 842 591 1063 608 Q1220 618 1357 708 Q1180 674 1020 707 C754 794 538 866 363 708 Q281 624 73 712', 122);
  paint('M75 707 C234 680 226 417 454 417 C592 417 664 539 565 609 Q598 526 504 545 Q421 578 508 643 Q423 608 419 558 C424 503 503 497 535 514 Q490 466 411 496 L426 478 Q338 487 275 565 L297 527 Q239 617 200 626 Q149 704 75 707');
  paint('M112 706 C274 650 269 453 473 457 C558 460 595 498 584 565 Q577 481 474 483 C305 481 273 661 112 706', 185);
  paint('M198 714 Q283 676 333 601 Q373 553 416 550 C353 579 400 705 566 731 Q431 731 344 644 Q309 684 198 714', 0);
  paint('M181 708 C280 660 276 543 406 529 M394 570 Q365 645 511 711 M481 614 Q624 761 882 634 Q1086 547 1312 690', 225, 9);
  paint('M314 689 C553 908 859 651 1116 649 Q1260 648 1356 708 Q1234 666 1068 697 C781 769 578 906 314 689', 237);
  paint('M515 726 Q718 772 958 645 Q756 727 515 726 M688 822 Q1030 659 1335 758 Q1097 694 688 822', 0);
  paint('M122 789 Q235 730 342 783 T587 837 M733 842 Q1126 669 1324 785 M924 821 Q1104 766 1224 808', 143, 7);
  paint('M192 678 Q294 443 454 462 Q298 493 192 678 M317 598 Q427 426 556 530 Q408 463 317 598 M459 570 Q414 635 588 691 Q470 638 459 570', 0);
  paint('M510 636 Q644 737 789 672 Q632 715 510 636 M701 739 Q985 598 1185 648 Q995 632 701 739', 0);
  for (let j = 0; j < 4; j++) {
    g.beginPath();
    for (let x = 105; x < 1340; x += 5) {
      const u = x / 1440;
      const mark = marks[(j * 11 + 7) * 64 + Math.floor(u * 64)] ?? 50;
      const y = 747 + j * 19 - 49 * Math.sin(u * 11 + .11 * j) + mark / 10;
      g.lineTo(x, y);
    }
    g.lineWidth = 8 - j;
    g.strokeStyle = j % 2 ? '#161616' : '#cccccc';
    g.stroke();
  }
  for (let i = 0; i < 110; i++) {
    const angle = i * 2.39996;
    const radius = 136 + (i * 37 % 101);
    const x = 463 + radius * Math.cos(angle);
    const y = 546 + radius * Math.sin(angle) * .83;
    if (y < 542) circle(x, y, 1 + (i * 19 % 7), 177);
  }
  return g.getImageData(0, 0, 1440, 960);
}
