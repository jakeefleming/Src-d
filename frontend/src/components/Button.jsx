import './Button.css';

function Button({ children, variant = 'primary', className = '', ...props }) {
  const baseClasses = 'btn btn-primary';
  
  return (
    <button 
      className={`${baseClasses} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export default Button;

