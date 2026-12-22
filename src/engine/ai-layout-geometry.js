// Canonical rational coordinates for structural comparisons, not pixel equality.
// CSS grid gaps may differ slightly with track count; those differences do not
// make an otherwise identical proportional composition a new concept.
export function gridFraction(value,columns){
 let a=value,b=columns;
 while(b){const remainder=a%b;a=b;b=remainder;}
 return value/a+'/'+columns/a;
}
export function desktopGeometry(element,columns,firstRow){
 return [gridFraction(element.column-1,columns),gridFraction(element.span,columns),element.row-firstRow,element.style?.rowSpan??1];
}
