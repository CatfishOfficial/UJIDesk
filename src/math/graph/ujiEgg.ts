/**
 * An easter egg: a graph line that's just UJI (in capitals) draws the letters
 * U, J and I once you press Enter on it. Until then it sits quietly, without
 * the usual "U, J and I aren't defined yet".
 */

export const isUjiEgg = (text: string) => text.replace(/\s+/g, '') === 'UJI';

/** The letters, as a student drew them in line segments. */
export const UJI_LINES = [
  // The U
  'y=-2x-7{-3.5<x<-3}',
  'y=2x+7.5{-6.75<x<-4.25}',
  'y=2x+9.5{-6.75<x<-4.75}',
  'y=2x+5{-5.5<x<-3}',
  'y=-2x-9.5{-4.75<x<-4.25}',
  'y=0{-4.75<x<-3.5}',
  'y=-1{-4.25<x<-3}',
  'y=-6{-6.75<x<-5.5}',
  'y=-2x-17.5{-8.25<x<-6.75}',
  'y=-2x-19.5{-9.25<x<-6.75}',
  'y=2x+17.5{-9.25<x<-6.75}',
  'y=2x+15.5{-8.25<x<-6.25}',
  'y=-2x-9.5{-6.75<x<-6.25}',
  'y=4{-6.75<x<-5.5}',
  'y=-1{-8.25<x<-7}',
  'y=3{-6.25<x<-5}',
  'y=2x+13{-7<x<-5}',
  'y=-2x-7{-5.5<x<-5}',
  'y=-2x-15{-7<x<-6.125}',
  // The J
  'y=1{-2<x<-0.5}',
  'y=4{0<x<1.5}',
  'y=2x+2{-1.25<x<0}',
  'y=-2x+2{-0.5<x<0}',
  'y=2x+4{-0.5<x<0}',
  'y=-2x+7{1.5<x<3}',
  'y=-2x+4{0<x<1.5}',
  'y=1{1.5<x<3}',
  'y=0{1<x<2.5}',
  'y=-2x-3{-2<x<-1.25}',
  'y=2x+5{-2.5<x<-2}',
  'y=-2x-5{-2.5<x<-1.25}',
  'y=2x-2{1<x<1.5}',
  'y=2x-5{2.5<x<3}',
  'y=-2x+2{0.5<x<1}',
  'y=2x{-1.25<x<0.5}',
  'y=2x-3{0.25<x<1.5}',
  'y=-2.5{-1.25<x<0.25}',
  // The I
  'y=2x-9{5.5<x<6}',
  'y=-2x+13{6.5<x<7}',
  'y=-2x+15{6<x<7.5}',
  'y=-2x+13{5.5<x<6}',
  'y=2x-13{5<x<6.5}',
  'y=2x-11{4.5<x<6}',
  'y=-2x+18{7.5<x<9}',
  'y=2x-15{7<x<7.5}',
  'y=2x-18{8.5<x<9}',
  'y=0{7.5<x<9}',
  'y=-1{7<x<8.5}',
  'y=-2x+7{4<x<4.5}',
  'y=-2x+5{3.5<x<5}',
  'y=-2x+7{5<x<5.5}',
  'y=2x-15{5<x<5.5}',
  'y=3{6<x<7.5}',
  'y=2x-9{3.5<x<4}',
  'y=-1{4<x<5}',
  'y=-5{5<x<6.5}',
  'y=-4{5.5<x<7}',
  'y=2x-18{6.5<x<7}',
  'y=2x-16{6.5<x<7.5}',
  'y=-2x+10{6.5<x<7}',
  'y=-3{5<x<6.5}',
];

/** As drawn above the letters come out a little tall, so they're squashed top to bottom about their middle. */
export const UJI_SQUISH = 0.70;
export const UJI_MID_Y = -1;
export const ujiSquish = (y: number) => UJI_MID_Y + UJI_SQUISH * (y - UJI_MID_Y);

/** Where the letters sit once squashed, for framing the view on them. */
export const UJI_BOX = { xmin: -9.25, xmax: 9, ymin: ujiSquish(-6), ymax: ujiSquish(4) };
